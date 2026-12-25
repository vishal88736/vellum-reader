from __future__ import annotations

import concurrent.futures
import hashlib
import json
import math
import os
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Protocol, runtime_checkable

import httpx
from PIL import Image, ImageDraw

from schemas.comic import (
    ComicChapter,
    ComicDialogueLine,
    ComicGenerationStatus,
    ComicPanel,
    ComicStyle,
    ContinuityAnchor,
    ContinuityBible,
)
from schemas.document import ContentBlock

ComicProgressCallback = Callable[[ComicGenerationStatus, int, int, int], None]

STYLE_PALETTES: dict[ComicStyle, dict[str, str]] = {
    "editorial_ink": {
        "bg": "#FAF6EE",
        "surface": "#FFFDF9",
        "accent_primary": "#1D4D4F",
        "accent_secondary": "#C85A32",
        "highlight": "#E8B655",
        "blush": "#F2B8A2",
        "ink": "#1A1916",
    },
    "webtoon": {
        "bg": "#F3EDE2",
        "surface": "#FFFDF9",
        "accent_primary": "#1D4D4F",
        "accent_secondary": "#C85A32",
        "highlight": "#E8B655",
        "blush": "#F2B8A2",
        "ink": "#143739",
    },
    "whiteboard": {
        "bg": "#FFFDF9",
        "surface": "#FAF6EE",
        "accent_primary": "#1D4D4F",
        "accent_secondary": "#C85A32",
        "highlight": "#E8B655",
        "blush": "#F2B8A2",
        "ink": "#1A1916",
    },
}

STYLE_PROMPT_MODIFIERS: dict[ComicStyle, str] = {
    "editorial_ink": (
        "New Yorker editorial ink illustration on warm cream parchment, crisp thick charcoal linework, "
        "flat muted teal/terracotta/gold spot colors, zero text baked into the image."
    ),
    "webtoon": (
        "Clean vertical webtoon illustration, crisp ink outlines, sunlit soft flat shading, expressive "
        "modern silhouettes, zero text or speech bubbles baked into the image."
    ),
    "whiteboard": (
        "Minimalist studio whiteboard explainer sketch, clean hand-drawn teal and terracotta marker "
        "diagrams on crisp off-white board, gold highlights, zero text baked into the image."
    ),
}

_INSIGHT_KEYWORDS_RE = re.compile(
    r"\b(?:key|insight|surprise|twist|remember|measurable|clarity|breakthrough|however|crucial|never|always)\b"
    r"|अक्षर|अमृत|स्मृति|ध्यान",
    re.IGNORECASE,
)


@dataclass(slots=True)
class PlannedPanel:
    panel_id: str
    source_block_ids: list[str]
    scene_prompt: str
    caption: str
    dialogue: list[ComicDialogueLine]
    is_twist_or_key_insight: bool


@dataclass(slots=True)
class PlannedScript:
    continuity_bible: ContinuityBible
    panels: list[PlannedPanel]


@runtime_checkable
class ComicScriptPlanner(Protocol):
    provider_name: str

    def plan_chapter(
        self,
        *,
        document_title: str,
        chapter_index: int,
        blocks: list[ContentBlock],
        style: ComicStyle,
        target_language: str,
        max_panels: int,
    ) -> PlannedScript:
        ...


@runtime_checkable
class ComicImageGenerator(Protocol):
    provider_name: str

    def render_panel(
        self,
        *,
        panel: PlannedPanel,
        style: ComicStyle,
        continuity_bible: ContinuityBible,
        output_path: Path,
        panel_index: int,
        total_panels: int,
    ) -> Path:
        ...


def validate_panel_provenance(
    panels: list[PlannedPanel],
    chapter_blocks: list[ContentBlock],
) -> None:
    """Strictly verify every panel links to >= 1 real block in the chapter."""
    valid_ids = {blk.block_id for blk in chapter_blocks}
    if not panels:
        raise ValueError("Comic script must produce at least one panel.")
    for panel in panels:
        if not panel.source_block_ids:
            raise ValueError(f"Panel {panel.panel_id} is missing mandatory source_block_ids provenance.")
        unknown = [bid for bid in panel.source_block_ids if bid not in valid_ids]
        if unknown:
            raise ValueError(
                f"Panel {panel.panel_id} references unknown source block ID(s): {', '.join(unknown)}"
            )


def _trim_sentence(text: str, limit: int = 135) -> str:
    cleaned = " ".join(text.split())
    if len(cleaned) <= limit:
        return cleaned
    cutoff = cleaned.rfind(" ", 0, limit - 1)
    if cutoff < 40:
        cutoff = limit - 1
    return cleaned[:cutoff].rstrip(".,;:") + "…"


class DeterministicComicScriptPlanner:
    """Grounded offline script planner producing locked continuity anchors and provenanced panels."""

    provider_name = "deterministic"

    def plan_chapter(
        self,
        *,
        document_title: str,
        chapter_index: int,
        blocks: list[ContentBlock],
        style: ComicStyle,
        target_language: str,
        max_panels: int,
    ) -> PlannedScript:
        if not blocks:
            raise ValueError("Cannot plan a comic chapter from zero blocks.")

        palette = STYLE_PALETTES[style]
        is_sanskrit_or_hindi = any(any("\u0900" <= ch <= "\u097F" for ch in b.text) for b in blocks)

        continuity = ContinuityBible(
            setting_style=STYLE_PROMPT_MODIFIERS[style],
            color_palette=[
                palette["bg"],
                palette["accent_primary"],
                palette["accent_secondary"],
                palette["highlight"],
                palette["ink"],
            ],
            entities=[
                ContinuityAnchor(
                    name="Reader",
                    role="Curious protagonist exploring the document",
                    visual_description=(
                        "Minimalist warm editorial figure in a deep teal coat (#1D4D4F) "
                        "carrying a cream notebook with crisp ink outlines."
                    ),
                    palette_hex=palette["accent_primary"],
                ),
                ContinuityAnchor(
                    name="Guide",
                    role="Editorial narrator synthesizing key insights",
                    visual_description=(
                        "Expressive scholar figure accented with terracotta scarf (#C85A32) "
                        "and gold round spectacles (#E8B655)."
                    ),
                    palette_hex=palette["accent_secondary"],
                ),
                ContinuityAnchor(
                    name="Concept Motif",
                    role="Recurring visual anchor for diagrams, tables, and formulas",
                    visual_description=(
                        "Gold geometric diamond and teal structural nodes consistent across panels"
                        + (" with serene Indic manuscript motifs." if is_sanskrit_or_hindi else ".")
                    ),
                    palette_hex=palette["highlight"],
                ),
            ],
            summary=(
                f"Locked visual continuity for '{document_title}' chapter {chapter_index + 1} "
                f"in {style} style (language={target_language})."
            ),
        )

        # Group chapter blocks sequentially into <= max_panels coherent panels.
        target_count = max(1, min(max_panels, len(blocks)))
        chunk_size = math.ceil(len(blocks) / target_count)
        groups = [blocks[i : i + chunk_size] for i in range(0, len(blocks), chunk_size)][:max_panels]

        anchor_note = (
            f"Continuity anchors: Reader ({continuity.entities[0].palette_hex}), "
            f"Guide ({continuity.entities[1].palette_hex}), "
            f"Concept Motif ({continuity.entities[2].palette_hex})."
        )

        panels: list[PlannedPanel] = []
        for idx, grp in enumerate(groups, start=1):
            source_ids = [b.block_id for b in grp]
            primary = grp[0]
            combined = " ".join(b.text for b in grp)
            is_insight = any(
                b.type in {"equation", "quote"} or bool(_INSIGHT_KEYWORDS_RE.search(b.text))
                for b in grp
            )
            caption_core = (
                "Comparison table summarizing key findings from this section."
                if primary.type == "table"
                else _trim_sentence(primary.text, limit=130)
            )
            if target_language.lower().split("-")[0] != "en" and not any(
                "\u0900" <= ch <= "\u097F" for ch in caption_core
            ):
                caption = f"[{target_language.upper()}] {caption_core}"
            else:
                caption = caption_core

            if primary.type == "equation":
                dialogue = [
                    ComicDialogueLine(speaker="Guide", line="Pause here — every symbol carries meaning."),
                    ComicDialogueLine(speaker="Reader", line=f"So { _trim_sentence(primary.text, 64) } captures the core rule!"),
                ]
            elif primary.type == "table":
                dialogue = [
                    ComicDialogueLine(speaker="Guide", line="Compare the rows side by side to spot the shift."),
                ]
            elif is_insight:
                dialogue = [
                    ComicDialogueLine(speaker="Reader", line="Wait — that changes how I read the entire chapter!"),
                ]
            elif len(grp) > 1:
                dialogue = [
                    ComicDialogueLine(speaker="Guide", line=_trim_sentence(grp[1].text, 100)),
                ]
            else:
                dialogue = [
                    ComicDialogueLine(speaker="Reader", line=_trim_sentence(primary.text, 95)),
                ]

            scene_prompt = (
                f"Panel {idx}/{len(groups)} ({primary.type}): visual metaphor for "
                f"'{_trim_sentence(combined, 140)}'. {anchor_note} "
                f"Style: {STYLE_PROMPT_MODIFIERS[style]}"
            )

            panels.append(
                PlannedPanel(
                    panel_id=f"ch{chapter_index + 1:02d}_panel_{idx:02d}",
                    source_block_ids=source_ids,
                    scene_prompt=scene_prompt,
                    caption=caption,
                    dialogue=dialogue,
                    is_twist_or_key_insight=is_insight,
                )
            )

        validate_panel_provenance(panels, blocks)
        return PlannedScript(continuity_bible=continuity, panels=panels)


class SarvamComicScriptPlanner:
    """Structured script planner backed by Sarvam-105B with deterministic fallback on errors."""

    provider_name = "sarvam-105b"

    def __init__(self, api_key: str, *, fallback: ComicScriptPlanner | None = None) -> None:
        self._api_key = api_key
        self._fallback = fallback or DeterministicComicScriptPlanner()

    def plan_chapter(
        self,
        *,
        document_title: str,
        chapter_index: int,
        blocks: list[ContentBlock],
        style: ComicStyle,
        target_language: str,
        max_panels: int,
    ) -> PlannedScript:
        blocks_payload = [
            {"block_id": b.block_id, "type": b.type, "page": b.page_number, "text": b.text[:500]}
            for b in blocks[:24]
        ]
        prompt = (
            "Return STRICT JSON with keys `continuity_bible` and `panels` for a text-free visual comic "
            f"of chapter {chapter_index + 1} of '{document_title}' in style '{style}' and narration "
            f"language '{target_language}'. Use at most {max_panels} panels. EVERY panel must include "
            "a non-empty `source_block_ids` list containing ONLY block_ids from the input blocks.\n"
            f"BLOCKS:\n{json.dumps(blocks_payload, ensure_ascii=False)}"
        )
        try:
            with httpx.Client(timeout=45.0) as client:
                resp = client.post(
                    "https://api.sarvam.ai/v1/chat/completions",
                    headers={
                        "api-subscription-key": self._api_key,
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": "sarvam-105b",
                        "reasoning_effort": None,
                        "messages": [
                            {
                                "role": "system",
                                "content": "You are an editorial comic script planner. Reply with valid JSON only.",
                            },
                            {"role": "user", "content": prompt},
                        ],
                    },
                )
                resp.raise_for_status()
                choice = resp.json()["choices"][0]["message"]
                raw = choice.get("content") or ""
                match = re.search(r"\{[\s\S]*\}", raw)
                if not match:
                    raise ValueError("LLM response did not contain JSON.")
                parsed = json.loads(match.group(0))
                bible = ContinuityBible.model_validate(parsed["continuity_bible"])
                panels = [
                    PlannedPanel(
                        panel_id=str(p.get("panel_id") or f"ch{chapter_index + 1:02d}_panel_{i:02d}"),
                        source_block_ids=[str(x) for x in p.get("source_block_ids", [])],
                        scene_prompt=str(p["scene_prompt"]),
                        caption=str(p["caption"]),
                        dialogue=[ComicDialogueLine.model_validate(d) for d in p.get("dialogue", [])],
                        is_twist_or_key_insight=bool(p.get("is_twist_or_key_insight", False)),
                    )
                    for i, p in enumerate(parsed.get("panels", []), start=1)
                ]
                validate_panel_provenance(panels, blocks)
                return PlannedScript(continuity_bible=bible, panels=panels)
        except Exception:
            return self._fallback.plan_chapter(
                document_title=document_title,
                chapter_index=chapter_index,
                blocks=blocks,
                style=style,
                target_language=target_language,
                max_panels=max_panels,
            )


def _hex_rgb(hex_color: str) -> tuple[int, int, int]:
    cleaned = hex_color.lstrip("#")
    return (int(cleaned[0:2], 16), int(cleaned[2:4], 16), int(cleaned[4:6], 16))


class ProceduralEditorialImageGenerator:
    """Zero-cost deterministic WebP comic panel renderer.

    Produces crisp, text-free 768x576 editorial compositions locked to the chosen style
    and continuity_bible anchor colors so native typography overlays stay sharp.
    """

    provider_name = "procedural-editorial"

    def render_panel(
        self,
        *,
        panel: PlannedPanel,
        style: ComicStyle,
        continuity_bible: ContinuityBible,
        output_path: Path,
        panel_index: int,
        total_panels: int,
    ) -> Path:
        _ = total_panels
        w, h = 768, 576
        palette = STYLE_PALETTES[style]
        bg = _hex_rgb(palette["bg"])
        surface = _hex_rgb(palette["surface"])
        primary = _hex_rgb(
            continuity_bible.entities[0].palette_hex
            if continuity_bible.entities
            else palette["accent_primary"]
        )
        secondary = _hex_rgb(
            continuity_bible.entities[1].palette_hex
            if len(continuity_bible.entities) > 1
            else palette["accent_secondary"]
        )
        gold = _hex_rgb(palette["highlight"])
        blush = _hex_rgb(palette["blush"])
        ink = _hex_rgb(palette["ink"])

        img = Image.new("RGB", (w, h), bg)
        draw = ImageDraw.Draw(img)
        digest = hashlib.sha256(panel.panel_id.encode("utf-8")).digest()
        variant = digest[0] % 3

        if style == "editorial_ink":
            # Subtle horizon paper band & fine diagonal hatch ticks
            draw.rectangle([0, 390, w, h], fill=(239, 232, 217))
            for x in range(28, w - 28, 36):
                draw.line([(x, 405), (x - 14, 422)], fill=(214, 204, 185), width=2)
            draw.line([(0, 390), (w, 390)], fill=ink, width=4)
        elif style == "webtoon":
            # Soft layered sky/horizon bands
            draw.rectangle([0, 0, w, 240], fill=(246, 240, 229))
            draw.ellipse([520 - variant * 80, 44, 650 - variant * 80, 174], fill=gold, outline=ink, width=3)
            draw.rectangle([0, 395, w, h], fill=(228, 221, 205))
            draw.line([(0, 395), (w, 395)], fill=ink, width=3)
        else:
            # Whiteboard grid dots
            for gx in range(48, w, 48):
                for gy in range(48, h, 48):
                    draw.ellipse([gx - 2, gy - 2, gx + 2, gy + 2], fill=(222, 214, 198))

        # Insight radial speed lines (no text!)
        if panel.is_twist_or_key_insight:
            cx, cy = w // 2, 240
            for angle_deg in range(0, 360, 24):
                rad = math.radians(angle_deg)
                x1 = cx + int(math.cos(rad) * 185)
                y1 = cy + int(math.sin(rad) * 155)
                x2 = cx + int(math.cos(rad) * 290)
                y2 = cy + int(math.sin(rad) * 235)
                draw.line([(x1, y1), (x2, y2)], fill=gold, width=4)

        # Central editorial scene geometry anchored to continuity bible entities
        # Left figure: Reader (consistent teal coat silhouette)
        rx = 210 if variant != 2 else 250
        ry = 300
        draw.rounded_rectangle([rx - 48, ry - 40, rx + 48, ry + 110], radius=24, fill=primary, outline=ink, width=5)
        draw.ellipse([rx - 30, ry - 102, rx + 30, ry - 42], fill=blush, outline=ink, width=5)
        # Notebook prop held by Reader
        draw.rectangle([rx + 28, ry + 12, rx + 82, ry + 64], fill=surface, outline=ink, width=4)
        draw.line([(rx + 55, ry + 12), (rx + 55, ry + 64)], fill=secondary, width=3)

        # Right figure / motif: Guide (consistent terracotta scarf silhouette)
        gx = 540 if variant != 2 else 505
        gy = 304
        if variant == 1:
            # Knowledge node diagram centerpiece instead of duplicate figure
            draw.rounded_rectangle([430, 145, 650, 345], radius=22, fill=surface, outline=ink, width=5)
            draw.line([(468, 285), (535, 200), (610, 248)], fill=primary, width=6)
            for nx, ny, col in [(468, 285, primary), (535, 200, gold), (610, 248, secondary)]:
                draw.ellipse([nx - 18, ny - 18, nx + 18, ny + 18], fill=col, outline=ink, width=4)
        else:
            draw.rounded_rectangle([gx - 46, gy - 34, gx + 46, gy + 106], radius=24, fill=secondary, outline=ink, width=5)
            draw.ellipse([gx - 28, gy - 96, gx + 28, gy - 38], fill=surface, outline=ink, width=5)
            # Round gold glasses continuity anchor
            draw.ellipse([gx - 20, gy - 76, gx - 2, gy - 58], outline=gold, width=4)
            draw.ellipse([gx + 2, gy - 76, gx + 20, gy - 58], outline=gold, width=4)
            draw.line([(gx - 2, gy - 67), (gx + 2, gy - 67)], fill=gold, width=3)

        # Connecting arc / concept diamond motif between Reader and insight node
        mid_y = 148 + (panel_index % 2) * 18
        draw.arc([245, mid_y - 32, 495, mid_y + 115], start=200, end=340, fill=secondary, width=5)
        diamond_x, diamond_y = w // 2, mid_y - 12
        diamond_r = 26 if panel.is_twist_or_key_insight else 18
        draw.polygon(
            [
                (diamond_x, diamond_y - diamond_r),
                (diamond_x + diamond_r, diamond_y),
                (diamond_x, diamond_y + diamond_r),
                (diamond_x - diamond_r, diamond_y),
            ],
            fill=gold,
            outline=ink,
            width=4,
        )

        # Crisp outer comic ink border
        border_w = 10 if style == "editorial_ink" else 7
        draw.rectangle([border_w // 2, border_w // 2, w - border_w // 2, h - border_w // 2], outline=ink, width=border_w)

        output_path.parent.mkdir(parents=True, exist_ok=True)
        img.save(output_path, format="WEBP", quality=84, method=4)
        return output_path


class ComicGenerationPipeline:
    """Two-stage comic generator: structured grounded script -> parallel WebP panel rendering."""

    def __init__(
        self,
        storage_dir: Path,
        *,
        script_planner: ComicScriptPlanner | None = None,
        image_generator: ComicImageGenerator | None = None,
        max_workers: int = 4,
    ) -> None:
        self.storage_dir = Path(storage_dir)
        self._planner = script_planner or DeterministicComicScriptPlanner()
        self._renderer = image_generator or ProceduralEditorialImageGenerator()
        self._max_workers = max(1, max_workers)

    def panels_dir(self, document_id: str, chapter_index: int, style: ComicStyle, target_language: str) -> Path:
        safe_lang = re.sub(r"[^a-zA-Z0-9_-]", "", target_language.lower()) or "en"
        path = (
            self.storage_dir
            / "documents"
            / document_id
            / "comics"
            / f"ch{chapter_index:02d}_{style}_{safe_lang}"
        )
        path.mkdir(parents=True, exist_ok=True)
        return path

    def find_panel_file(self, document_id: str, chapter_index: int, filename: str) -> Path | None:
        safe_name = Path(filename).name
        if safe_name != filename or ".." in filename:
            return None
        comics_root = self.storage_dir / "documents" / document_id / "comics"
        if not comics_root.exists():
            return None
        prefix = f"ch{chapter_index:02d}_"
        for subdir in sorted(comics_root.iterdir(), reverse=True):
            if subdir.is_dir() and subdir.name.startswith(prefix):
                candidate = subdir / safe_name
                if candidate.exists():
                    return candidate
        return None

    def generate_chapter(
        self,
        *,
        document_id: str,
        document_title: str,
        chapter_index: int,
        blocks: list[ContentBlock],
        style: ComicStyle,
        target_language: str,
        max_panels: int = 6,
        on_progress: ComicProgressCallback | None = None,
    ) -> ComicChapter:
        def report(status: ComicGenerationStatus, rendered: int, total: int, pct: int) -> None:
            if on_progress is not None:
                on_progress(status, rendered, total, pct)

        report("planning_script", 0, 0, 15)

        script = self._planner.plan_chapter(
            document_title=document_title,
            chapter_index=chapter_index,
            blocks=blocks,
            style=style,
            target_language=target_language,
            max_panels=max_panels,
        )
        # Re-validate provenance defensively even if a custom planner was injected.
        validate_panel_provenance(script.panels, blocks)

        total_panels = len(script.panels)
        out_dir = self.panels_dir(document_id, chapter_index, style, target_language)
        report("rendering_panels", 0, total_panels, 30)

        rendered_urls: dict[str, str] = {}
        completed = 0

        def _render_one(idx_panel: tuple[int, PlannedPanel]) -> tuple[str, str]:
            idx, panel = idx_panel
            filename = f"{panel.panel_id}.webp"
            out_path = out_dir / filename
            self._renderer.render_panel(
                panel=panel,
                style=style,
                continuity_bible=script.continuity_bible,
                output_path=out_path,
                panel_index=idx,
                total_panels=total_panels,
            )
            url = f"/v1/documents/{document_id}/chapters/{chapter_index}/comic/panels/{filename}"
            return (panel.panel_id, url)

        with concurrent.futures.ThreadPoolExecutor(max_workers=min(self._max_workers, total_panels)) as pool:
            futures = [pool.submit(_render_one, item) for item in enumerate(script.panels)]
            for future in concurrent.futures.as_completed(futures):
                panel_id, url = future.result()
                rendered_urls[panel_id] = url
                completed += 1
                pct = 30 + int((completed / total_panels) * 65)
                report("rendering_panels", completed, total_panels, pct)

        comic_panels = [
            ComicPanel(
                panel_id=p.panel_id,
                source_block_ids=p.source_block_ids,
                scene_prompt=p.scene_prompt,
                caption=p.caption,
                dialogue=p.dialogue,
                is_twist_or_key_insight=p.is_twist_or_key_insight,
                image_url=rendered_urls[p.panel_id],
            )
            for p in script.panels
        ]

        chapter = ComicChapter(
            document_id=document_id,
            chapter_index=chapter_index,
            style=style,
            target_language=target_language,
            continuity_bible=script.continuity_bible,
            panels=comic_panels,
        )
        report("ready", total_panels, total_panels, 100)
        return chapter


def get_script_planner(api_key: str | None = None) -> ComicScriptPlanner:
    resolved = api_key if api_key is not None else os.environ.get("SARVAM_API_KEY")
    if resolved:
        return SarvamComicScriptPlanner(api_key=resolved)
    return DeterministicComicScriptPlanner()
