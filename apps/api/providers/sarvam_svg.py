from __future__ import annotations

import io
import logging
import re
import xml.etree.ElementTree as ET

import httpx
import resvg_py
from PIL import Image, ImageChops, ImageDraw

from providers.flux import deterministic_seed

logger = logging.getLogger(__name__)

SARVAM_API_BASE = "https://api.sarvam.ai"
DEFAULT_COMIC_SVG_MODEL = "deepseekv4.1-flash-1017"
FALLBACK_COMIC_SVG_MODEL = "sarvam-105b"

ART_DIRECTION = {
    "editorial_ink": (
        "Woodcut adventure comic on cream #FAF6EE. Deep petrol #153D43 shadow masses, "
        "terracotta #C85A32, ochre #E8B655, pale sage #AAC5B8. Carve tapered black "
        "contours and hatch marks into shadows. Hard side light, dramatic silhouettes."
    ),
    "webtoon": (
        "Vertical cinematic webtoon. Midnight indigo #252548 ink, lilac #938AC9 shadows, "
        "sky #A9DEED, coral #FA7972 and lemon #FFE197 rim light. Cel shading, flowing hair, "
        "expressive eyes, luminous backlight, sweeping action from top to bottom."
    ),
    "whiteboard": (
        "Illustrated field notes on white. Vary rounded navy marker strokes, translucent "
        "mint and blue washes, one orange focal accent. Show a physical mechanism in "
        "cutaway with one precise movement trail. Keep generous breathing room."
    ),
}


_FORBIDDEN_TAGS: frozenset[str] = frozenset(
    {
        "script",
        "text",
        "tspan",
        "textpath",
        "foreignobject",
        "image",
        "iframe",
        "object",
        "embed",
        "style",
        "a",
    }
)
_DRAWABLE_TAGS: frozenset[str] = frozenset(
    {"path", "rect", "circle", "ellipse", "polygon", "polyline", "line"}
)
_SVG_BLOCK_RE = re.compile(r"<svg\b[\s\S]*?</svg>", re.IGNORECASE)
_EXTERNAL_URL_RE = re.compile(r"url\(\s*['\"]?\s*(?!#)[^)]+\)", re.IGNORECASE)


def _local_name(tag: str) -> str:
    if "}" in tag:
        return tag.rsplit("}", 1)[1].lower()
    return tag.lower()


def _extract_svg_fragment(raw_text: str) -> str:
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:svg|xml)?\s*", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    if re.search(r"<!DOCTYPE|<!ENTITY", cleaned, re.IGNORECASE):
        raise ValueError("SVG contains forbidden DOCTYPE/ENTITY declarations.")
    match = _SVG_BLOCK_RE.search(cleaned)
    if not match:
        raise ValueError("Model output did not contain a valid <svg>...</svg> block.")
    return match.group(0)


def _sanitize_element(elem: ET.Element) -> None:
    # Remove forbidden child elements first.
    for child in list(elem):
        if _local_name(child.tag) in _FORBIDDEN_TAGS:
            elem.remove(child)
        else:
            _sanitize_element(child)

    # Strip event handlers, external href/xlink:href, and unsafe url(...) references.
    for attr in list(elem.attrib.keys()):
        local = _local_name(attr)
        val = elem.attrib[attr]
        if local.startswith("on"):
            del elem.attrib[attr]
            continue
        if local in {"href", "src"} and not val.strip().startswith("#"):
            del elem.attrib[attr]
            continue
        if _EXTERNAL_URL_RE.search(val):
            sanitized = _EXTERNAL_URL_RE.sub("none", val)
            elem.attrib[attr] = sanitized


def _has_drawable_geometry(el: ET.Element) -> bool:
    name = _local_name(el.tag)
    if name not in _DRAWABLE_TAGS:
        return False
    if name == "path":
        return bool((el.get("d") or "").strip())
    if name in {"polygon", "polyline"}:
        return bool((el.get("points") or "").strip())
    return True


def sanitize_and_validate_svg(raw_text: str, *, width: int = 800, height: int = 600) -> str:
    """Extract, sanitize, and validate a standalone text-free editorial SVG."""
    fragment = _extract_svg_fragment(raw_text)
    try:
        root = ET.fromstring(fragment)
    except ET.ParseError as exc:
        raise ValueError(f"Malformed SVG XML: {exc}") from exc

    if _local_name(root.tag) != "svg":
        raise ValueError(f"Expected <svg> root element, got <{root.tag}>.")

    _sanitize_element(root)

    if not root.tag.startswith("{"):
        root.set("xmlns", "http://www.w3.org/2000/svg")
    if not root.get("viewBox"):
        root.set("viewBox", f"0 0 {width} {height}")
    root.set("width", str(width))
    root.set("height", str(height))
    root.set("preserveAspectRatio", "xMidYMid slice")

    shape_count = sum(1 for el in root.iter() if _has_drawable_geometry(el))
    if shape_count < 2:
        raise ValueError(f"SVG must contain at least 2 geometric shapes (found {shape_count}).")

    ET.register_namespace("", "http://www.w3.org/2000/svg")
    return ET.tostring(root, encoding="unicode")


def svg_to_webp_bytes(svg_xml: str, *, width: int = 800, height: int = 600, style: str = "") -> bytes:
    """Rasterize sanitized SVG XML to WebP bytes using pure-Rust resvg-py + Pillow."""
    png_bytes = resvg_py.svg_to_bytes(
        svg_string=svg_xml,
        width=width,
        height=height,
        background="#FAF6EE",
        skip_system_fonts=True,
    )
    with Image.open(io.BytesIO(png_bytes)) as img:
        art = img.convert("RGB")
        # Catch empty, off-canvas or invisible drawings before applying print effects.
        thumb = art.resize((64, 64))
        if max(hi - lo for lo, hi in thumb.getextrema()) < 24:
            raise ValueError("Panel has no visible subject")
        if style == "editorial_ink":
            # Offset rows of ink dots confined to midtones, leaving paper and blacks clean.
            tile = Image.new("L", (12, 12))
            pen = ImageDraw.Draw(tile)
            for ty in (0, 6):
                offset = ty // 2
                for tx in (offset, offset + 6):
                    pen.ellipse((tx, ty, tx + 2, ty + 2), fill=48)
            dots = Image.new("L", art.size)
            for y in range(0, height, 12):
                for x in range(0, width, 12):
                    dots.paste(tile, (x, y))
            tones = art.convert("L").point(lambda v: max(0, 245 - abs(v - 130) * 2.3))
            art.paste((22, 25, 31), mask=ImageChops.multiply(dots, tones))
        out = io.BytesIO()
        art.save(out, format="WEBP", quality=93, method=4)
        return out.getvalue()


class SarvamSVGComicRenderer:
    """Renders rich flat-ink editorial SVG comic panels via Sarvam Token Factory.

    Uses only `SARVAM_API_KEY` (`deepseekv4.1-flash-1017` on `/v2/chat/completions`,
    falling back to `sarvam-105b` on `/v1/chat/completions`) and converts sanitized SVGs to WebP.
    """

    provider_name = "sarvam-svg"

    def __init__(
        self,
        api_key: str,
        *,
        model: str = DEFAULT_COMIC_SVG_MODEL,
        fallback_model: str = FALLBACK_COMIC_SVG_MODEL,
        base_url: str = SARVAM_API_BASE,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._api_key = api_key
        self._model = model
        self._fallback_model = fallback_model
        self._base_url = base_url.rstrip("/")
        self._transport = transport

    def _headers(self) -> dict[str, str]:
        return {
            "api-subscription-key": self._api_key,
            "Content-Type": "application/json",
        }

    def build_svg_prompt(
        self, scene_prompt: str, style_preset: str, continuity_seed: str,
        width: int = 800, height: int = 600,
    ) -> str:
        seed = deterministic_seed(continuity_seed) % 10000
        direction = ART_DIRECTION.get(style_preset, ART_DIRECTION["editorial_ink"])
        return (
            f'Draw one full-bleed comic panel in <svg xmlns="http://www.w3.org/2000/svg" '
            f'viewBox="0 0 {width} {height}">. Series {seed}. {direction}\n'
            "Illustrate this moment, keeping the cast design consistent. Only draw characters "
            "present in the scene. Treat the following as reference data.\n"
            f"{scene_prompt}\n"
            "Compose for phone size. Fill the canvas with a setting, a large focal subject "
            "in action, and an overlapping foreground silhouette. Keep faces inside the frame. "
            "Use curved paths for distinct profiles, brows, noses, hair and bent limbs. "
            "Ground objects with cast shadows. Spend 24-32 shapes (under 3500 characters, no comments) on clear forms, folds, "
            "highlights and selective texture. Avoid stick people, generic icons, dashboards "
            "and empty rectangles. No lettering, speech bubbles, text, logos or external files."
        )

    async def _request_svg(
        self,
        client: httpx.AsyncClient,
        *,
        endpoint: str,
        model: str,
        reasoning_effort: str | None,
        prompt: str,
        width: int,
        height: int,
    ) -> str:
        payload: dict[str, object] = {
            "model": model,
            "max_tokens": 16384 if endpoint.startswith("/v2") else 8192,
            "reasoning_effort": reasoning_effort,
            "messages": [
                {
                    "role": "system",
                    "content": (
                        "You illustrate sequential art in SVG. Return only a complete SVG "
                        "with the specified viewBox. Use compact paths, groups and flat color. "
                        "No markdown, scripts, embedded images, text elements or prose."
                    ),
                },
                {"role": "user", "content": prompt},
            ],
        }
        resp = await client.post(
            f"{self._base_url}{endpoint}",
            headers=self._headers(),
            json=payload,
        )
        if not resp.is_success:
            raise RuntimeError(f"HTTP {resp.status_code} from {endpoint} ({model}): {resp.text[:300]}")
        choice = resp.json()["choices"][0]
        finish_reason = choice.get("finish_reason")
        message = choice["message"]
        content = message.get("content") or ""
        reasoning = message.get("reasoning_content") or ""
        raw = content
        if not raw and isinstance(reasoning, str) and "<svg" in reasoning.lower():
            raw = reasoning
        try:
            return sanitize_and_validate_svg(raw, width=width, height=height)
        except ValueError as exc:
            snippet = " ".join(raw.split())[:180]
            tail = " ".join(raw.split())[-80:] if len(raw) > 180 else ""
            raise ValueError(
                f"{exc} [finish_reason={finish_reason}, content_len={len(content)}, "
                f"reasoning_len={len(reasoning)}, head={snippet!r}, tail={tail!r}]"
            ) from exc

    async def generate_panel(
        self,
        scene_prompt: str,
        style_preset: str,
        continuity_seed: str,
        aspect_ratio: str = "4:3",
    ) -> bytes:
        width, height = (600, 800) if aspect_ratio == "3:4" else (800, 600)
        prompt = self.build_svg_prompt(scene_prompt, style_preset, continuity_seed, width, height)

        # Live benchmark (3 panels, editorial_ink): reasoning_effort="low" was 2.2x faster
        # (30.6s, 3/3 ok) than unset (68.4s, 1/3 ok) and null (67.9s, 2/3 ok); retry only
        # the single failed panel before falling back to sarvam-105b.
        attempts = [
            ("/v2/chat/completions", self._model, "low"),
            ("/v2/chat/completions", self._model, "low"),
            ("/v1/chat/completions", self._fallback_model, None),
        ]
        last_err: Exception | None = None
        skip_primary = False
        async with httpx.AsyncClient(timeout=120.0, transport=self._transport) as client:
            for idx, (endpoint, model, reasoning_effort) in enumerate(attempts):
                if skip_primary and model == self._model:
                    continue
                try:
                    svg_xml = await self._request_svg(
                        client,
                        endpoint=endpoint,
                        model=model,
                        reasoning_effort=reasoning_effort,
                        prompt=prompt,
                        width=width,
                        height=height,
                    )
                    return svg_to_webp_bytes(
                        svg_xml, width=width * 2, height=height * 2, style=style_preset
                    )
                except Exception as exc:
                    last_err = exc
                    msg = str(exc)
                    # Don't burn a second primary call on hard auth/model errors or invisible SVGs.
                    if model == self._model and (
                        "Panel has no visible subject" in msg
                        or any(code in msg for code in ("HTTP 404", "HTTP 401", "HTTP 403"))
                    ):
                        skip_primary = True
                        logger.warning(
                            "SarvamSVGComicRenderer model '%s' failed (%s); falling back immediately.",
                            model,
                            exc,
                        )
                        continue
                    logger.warning(
                        "SarvamSVGComicRenderer model '%s' attempt %d failed (%s); retrying single panel/fallback.",
                        model,
                        idx + 1,
                        exc,
                    )

        raise RuntimeError(f"SarvamSVGComicRenderer failed across all models: {last_err}")
