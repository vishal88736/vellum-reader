from __future__ import annotations

import io
import logging
import re
import xml.etree.ElementTree as ET

import httpx
import resvg_py
from PIL import Image

from providers.flux import deterministic_seed

logger = logging.getLogger(__name__)

SARVAM_API_BASE = "https://api.sarvam.ai"
DEFAULT_COMIC_SVG_MODEL = "deepseekv4.1-flash-1017"
FALLBACK_COMIC_SVG_MODEL = "sarvam-105b"

AKSHARA_PALETTE_HEX = ("#FAF6EE", "#F3EDE2", "#1D4D4F", "#C85A32", "#E8B655", "#1A1916")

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


def sanitize_and_validate_svg(raw_text: str) -> str:
    """Extract, sanitize, and validate a standalone text-free editorial SVG."""
    fragment = _extract_svg_fragment(raw_text)
    try:
        root = ET.fromstring(fragment)
    except ET.ParseError as exc:
        raise ValueError(f"Malformed SVG XML: {exc}") from exc

    if _local_name(root.tag) != "svg":
        raise ValueError(f"Expected <svg> root element, got <{root.tag}>.")

    _sanitize_element(root)

    # Guarantee clean SVG namespace and 800x500 viewBox for consistent panel framing.
    if not root.attrib.get("xmlns"):
        root.attrib["xmlns"] = "http://www.w3.org/2000/svg"
    if not root.attrib.get("viewBox"):
        root.attrib["viewBox"] = "0 0 800 500"
    root.attrib["width"] = "800"
    root.attrib["height"] = "500"

    shape_count = sum(1 for el in root.iter() if _local_name(el.tag) in _DRAWABLE_TAGS)
    if shape_count < 2:
        raise ValueError(f"SVG must contain at least 2 geometric shapes (found {shape_count}).")

    ET.register_namespace("", "http://www.w3.org/2000/svg")
    return ET.tostring(root, encoding="unicode")


def svg_to_webp_bytes(svg_xml: str, *, width: int = 800, height: int = 500) -> bytes:
    """Rasterize sanitized SVG XML to WebP bytes using pure-Rust resvg-py + Pillow."""
    png_bytes = resvg_py.svg_to_bytes(
        svg_string=svg_xml,
        width=width,
        height=height,
        background="#FAF6EE",
        skip_system_fonts=True,
    )
    with Image.open(io.BytesIO(png_bytes)) as img:
        out = io.BytesIO()
        img.convert("RGB").save(out, format="WEBP", quality=86, method=4)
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

    def build_svg_prompt(self, scene_prompt: str, style_preset: str, continuity_seed: str) -> str:
        seed = deterministic_seed(continuity_seed) % 10000
        palette = ", ".join(AKSHARA_PALETTE_HEX)
        return (
            f"Create a standalone flat-ink editorial SVG illustration (viewBox=\"0 0 800 500\") "
            f"for style preset '{style_preset}' (composition seed {seed}).\n"
            f"SCENE: {scene_prompt}\n"
            f"STRICT RULES:\n"
            f"- Output ONLY raw <svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 800 500\">...</svg>.\n"
            f"- Use ONLY this warm editorial palette: {palette}.\n"
            f"- Keep it bold, iconic, and compact: 10 to 20 clean geometric shapes "
            f"(<rect>, <circle>, <ellipse>, <polygon>, <path>, <line>), under 80 lines total, "
            f"with clear background, midground, and foreground layers matching the scene.\n"
            f"- Use crisp thick #1A1916 ink strokes (stroke-width 2.5 to 5) and flat fills.\n"
            f"- STRICTLY ZERO <text>, <tspan>, letters, numbers, labels, speech bubbles, scripts, or external URLs."
        )

    async def _request_svg(
        self,
        client: httpx.AsyncClient,
        *,
        endpoint: str,
        model: str,
        reasoning_effort: str | None,
        prompt: str,
    ) -> str:
        payload: dict[str, object] = {
            "model": model,
            "max_tokens": 8192,
            "reasoning_effort": reasoning_effort,
            "messages": [
                {
                    "role": "system",
                    "content": (
                        "You are an expert New Yorker flat-ink vector illustrator. "
                        "Output a single compact, complete <svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 800 500\">...</svg> "
                        "(10-20 shapes, under 80 lines). Never include <text>, <script>, prose, or truncated markup."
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
            return sanitize_and_validate_svg(raw)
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
        prompt = self.build_svg_prompt(scene_prompt, style_preset, continuity_seed)
        width, height = (800, 500) if aspect_ratio != "3:4" else (600, 800)

        attempts = [
            ("/v2/chat/completions", self._model, None),
            ("/v1/chat/completions", self._fallback_model, None),
        ]
        last_err: Exception | None = None
        async with httpx.AsyncClient(timeout=60.0, transport=self._transport) as client:
            for endpoint, model, reasoning_effort in attempts:
                try:
                    svg_xml = await self._request_svg(
                        client,
                        endpoint=endpoint,
                        model=model,
                        reasoning_effort=reasoning_effort,
                        prompt=prompt,
                    )
                    return svg_to_webp_bytes(svg_xml, width=width, height=height)
                except Exception as exc:
                    last_err = exc
                    logger.warning(
                        "SarvamSVGComicRenderer model '%s' failed (%s); trying fallback if available.",
                        model,
                        exc,
                    )

        raise RuntimeError(f"SarvamSVGComicRenderer failed across all models: {last_err}")
