from __future__ import annotations

import html as html_lib
import json
import logging
import re
import time
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

import httpx

from providers.sarvam import SARVAM_API_BASE, TRANSLATE_BCP47, resolve_bcp47
from providers.sarvam_svg import _has_drawable_geometry, _local_name
from schemas.document import ContentBlock, SimulateBlockResponse

logger = logging.getLogger(__name__)

SIMULATION_MODEL = "deepseekv4.1-flash-1017"
SIMULATION_FALLBACK_MODEL = "sarvam-105b"
SIMULATION_CSP = (
    "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline';"
)

_RTL_LANGS: frozenset[str] = frozenset({"ur", "ks", "sd"})

_LANG_LABELS: dict[str, str] = {
    "en": "English",
    "hi": "Hindi (Devanagari script)",
    "sa": "Sanskrit (Devanagari script)",
    "ta": "Tamil script",
    "te": "Telugu script",
    "bn": "Bengali script",
    "mr": "Marathi (Devanagari script)",
    "ml": "Malayalam script",
    "or": "Odia script",
    "od": "Odia script",
    "gu": "Gujarati script",
    "kn": "Kannada script",
    "pa": "Punjabi (Gurmukhi script)",
    "ur": "Urdu (Perso-Arabic script, RTL)",
    "as": "Assamese script",
    "ne": "Nepali (Devanagari script)",
    "kok": "Konkani (Devanagari script)",
    "mai": "Maithili (Devanagari script)",
    "doi": "Dogri (Devanagari script)",
    "brx": "Bodo (Devanagari script)",
    "mni": "Manipuri (Meitei Mayek or Bengali script)",
    "sat": "Santali (Ol Chiki script)",
    "ks": "Kashmiri (Perso-Arabic script, RTL)",
    "sd": "Sindhi (Perso-Arabic script, RTL)",
}

_FORBIDDEN_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("XXE/ENTITY declaration", re.compile(r"<!ENTITY|<!DOCTYPE\s+[^>]*\[", re.IGNORECASE)),
    ("external <script src>", re.compile(r"<script\b[^>]*\bsrc\s*=", re.IGNORECASE)),
    ("forbidden embedded tag", re.compile(r"<\s*(?:link|iframe|object|embed|form|img|video|audio|base)\b", re.IGNORECASE)),
    ("CSS @import", re.compile(r"@import\b", re.IGNORECASE)),
    ("external url()", re.compile(r"url\(\s*['\"]?\s*(?!#)[^)]+\)", re.IGNORECASE)),
    ("fetch()", re.compile(r"\bfetch\s*\(", re.IGNORECASE)),
    ("XMLHttpRequest", re.compile(r"\bXMLHttpRequest\b", re.IGNORECASE)),
    ("WebSocket", re.compile(r"\bWebSocket\b", re.IGNORECASE)),
    ("EventSource", re.compile(r"\bEventSource\b", re.IGNORECASE)),
    ("sendBeacon", re.compile(r"\bsendBeacon\b", re.IGNORECASE)),
    ("dynamic import()", re.compile(r"\bimport\s*\(", re.IGNORECASE)),
    ("storage/cookie access", re.compile(r"\b(?:document\.cookie|localStorage|sessionStorage|indexedDB)\b", re.IGNORECASE)),
    ("parent/top frame access", re.compile(r"\b(?:window\.parent|window\.top|document\.domain)\b", re.IGNORECASE)),
    ("eval/Function constructor", re.compile(r"\b(?:eval\s*\(|new\s+Function\b)", re.IGNORECASE)),
    ("external href/xlink:href", re.compile(r"""\b(?:xlink:)?href\s*=\s*['"]\s*(?!#)[^'"]+['"]""", re.IGNORECASE)),
    ("protocol-relative URL", re.compile(r"(?<![:\w])//[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}")),
]

_SAFE_XMLNS_RE = re.compile(
    r"""\bxmlns(?::xlink)?\s*=\s*['"]http://www\.w3\.org/(?:2000/svg|1999/xlink)['"]""",
    re.IGNORECASE,
)
_ANY_HTTP_RE = re.compile(r"\bhttps?://", re.IGNORECASE)
_SVG_BLOCK_RE = re.compile(r"<svg\b[\s\S]*?</svg>", re.IGNORECASE)
_STYLE_TAG_RE = re.compile(r"<style\b[^>]*>([\s\S]*?)</style>", re.IGNORECASE)
_SCRIPT_INLINE_RE = re.compile(r"<script\b[^>]*>([\s\S]*?)</script>", re.IGNORECASE)
_HEAD_TAG_RE = re.compile(r"<head\b[^>]*>([\s\S]*?)</head>", re.IGNORECASE)
_BODY_TAG_RE = re.compile(r"<body\b[^>]*>([\s\S]*?)</body>", re.IGNORECASE)
_META_CSP_RE = re.compile(
    r"<meta\b[^>]*http-equiv\s*=\s*['\"]?content-security-policy['\"]?[^>]*>",
    re.IGNORECASE,
)


_FENCED_HTML_RE = re.compile(r"```(?:html|htm|xml|svg)?\s*([\s\S]*?)\s*```", re.IGNORECASE)
_FULL_DOC_RE = re.compile(r"(<!doctype\s+html[\s\S]*?</html>|<html\b[\s\S]*?</html>)", re.IGNORECASE)
_HTML_START_RE = re.compile(r"<(?:style|div|section|main|article|svg)\b", re.IGNORECASE)
_HTML_END_TAGS = ("</script>", "</div>", "</section>", "</main>", "</article>", "</svg>")


def _strip_code_fences(raw: str) -> str:
    cleaned = raw.strip()
    # Extract fenced HTML block even when the model prepends/appends prose commentary.
    fenced = _FENCED_HTML_RE.search(cleaned)
    if fenced:
        return fenced.group(1).strip()
    doc_match = _FULL_DOC_RE.search(cleaned)
    if doc_match:
        return doc_match.group(1).strip()
    return cleaned


def _validate_svg_geometry(fragment: str) -> None:
    svg_match = _SVG_BLOCK_RE.search(fragment)
    if not svg_match:
        raise ValueError("Simulation HTML must contain a valid <svg>...</svg> diagram.")
    svg_xml = svg_match.group(0)
    # Remove any HTML entities that strict XML parser wouldn't know before parsing.
    svg_xml_safe = svg_xml.replace("&nbsp;", "&#160;")
    try:
        root = ET.fromstring(svg_xml_safe)
    except ET.ParseError as exc:
        raise ValueError(f"Malformed SVG XML inside simulation: {exc}") from exc
    if _local_name(root.tag) != "svg":
        raise ValueError("Expected <svg> root element in simulation diagram.")
    if not root.get("viewBox"):
        raise ValueError("Simulation <svg> must declare a responsive viewBox attribute.")
    shapes = sum(1 for el in root.iter() if _has_drawable_geometry(el))
    if shapes < 2:
        raise ValueError(f"Simulation <svg> must contain at least 2 drawable shapes (found {shapes}).")


def sanitize_and_wrap_simulation_html(
    raw_html: str,
    *,
    title: str,
    language: str,
    rtl: bool,
) -> str:
    """Validate self-contained simulation HTML+SVG+JS and wrap with a strict CSP meta tag."""
    cleaned = _strip_code_fences(raw_html)
    if not cleaned:
        raise ValueError("Model returned empty simulation HTML.")

    # Reject forbidden APIs, tags, and URLs BEFORE wrapping.
    for label, pattern in _FORBIDDEN_PATTERNS:
        if pattern.search(cleaned):
            raise ValueError(f"Simulation rejected due to forbidden {label}.")

    # Allow ONLY the two standard W3C SVG/XLink namespace URIs; reject any other http(s) URL.
    without_ns = _SAFE_XMLNS_RE.sub("", cleaned)
    if _ANY_HTTP_RE.search(without_ns):
        raise ValueError("Simulation rejected due to forbidden external http(s) URL.")

    _validate_svg_geometry(cleaned)

    # Extract styles, body markup, and inline scripts safely (never trusting raw <head> CSP tags).
    head_match = _HEAD_TAG_RE.search(cleaned)
    body_match = _BODY_TAG_RE.search(cleaned)
    styles = _STYLE_TAG_RE.findall(head_match.group(1)) if head_match else []
    body_inner = body_match.group(1).strip() if body_match else cleaned
    # Strip any stray <meta> CSP tags if body_inner was the raw snippet.
    body_inner = _META_CSP_RE.sub("", body_inner)
    if not body_match:
        # Remove head-level styles we already know stay inside body_inner cleanly.
        pass

    direction = "rtl" if rtl else "ltr"
    safe_title = html_lib.escape(title[:120] or "Interactive Diagram")
    safe_lang = html_lib.escape(language[:16] or "en")
    extra_css = "\n".join(styles)

    return (
        f'<!DOCTYPE html><html lang="{safe_lang}" dir="{direction}"><head>'
        f'<meta charset="utf-8">'
        f'<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=3">'
        f'<meta http-equiv="Content-Security-Policy" content="{SIMULATION_CSP}">'
        f"<title>{safe_title}</title>"
        "<style>"
        "*,*::before,*::after{box-sizing:border-box;}"
        "html,body{margin:0;padding:0;width:100%;max-width:100%;overflow-x:hidden;"
        "background:#FAF6EE;color:#2E2318;"
        "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','Noto Sans','Noto Sans Devanagari','Noto Sans Tamil',sans-serif;}"
        "body{padding:12px;}"
        "svg{max-width:100%;height:auto;display:block;}"
        f"{extra_css}"
        "</style></head>"
        f"<body>{body_inner}</body></html>"
    )


def build_fallback_simulation_html(
    *,
    equation: str,
    context: str,
    language: str,
    rtl: bool,
    localized_steps: list[str] | None = None,
    localized_labels: dict[str, str] | None = None,
) -> str:
    """Grounded Storybook-Forest interactive fallback when live LLM is unavailable."""
    eq_safe = html_lib.escape(equation.strip()[:140] or "y = f(x)")
    ctx_short = html_lib.escape(" ".join(context.split())[:160])
    labels = localized_labels or {
        "prev": "Prev",
        "play": "Play",
        "pause": "Pause",
        "next": "Next",
        "step_word": "Step",
        "title": "Conceptual Flow",
    }
    steps = localized_steps or [
        f"Start with the initial input state for {equation.strip()[:60]}.",
        "Evaluate the core term governing change over time or position.",
        "Higher stability or weight slows decay and preserves signal.",
        f"Final output balance shown in context: { ' '.join(context.split())[:90] or eq_safe }.",
    ]
    is_decay = "e^" in equation or "exp" in equation.lower() or "R(t)" in equation
    steps_json = json.dumps(steps, ensure_ascii=False).replace("</", "<\\/")
    labels_json = json.dumps(labels, ensure_ascii=False).replace("</", "<\\/")
    text_align = "right" if rtl else "left"

    if is_decay:
        diagram_svg = (
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 190" role="img">'
            '<rect x="0" y="0" width="360" height="190" rx="12" fill="#FFFDF9" stroke="#DDD4C3" stroke-width="1.5"/>'
            '<line x1="42" y1="152" x2="334" y2="152" stroke="#6E6354" stroke-width="1.5"/>'
            '<line x1="42" y1="24" x2="42" y2="152" stroke="#6E6354" stroke-width="1.5"/>'
            '<path id="curve-fast" d="M42,36 Q115,122 328,146" fill="none" stroke="#C85A32" stroke-width="2.5" stroke-dasharray="5,4"/>'
            '<path id="curve-strong" d="M42,36 Q155,58 328,108" fill="none" stroke="#1F4A23" stroke-width="3"/>'
            '<circle id="marker" cx="42" cy="36" r="7" fill="#E8B655" stroke="#2E2318" stroke-width="2"/>'
            '<text x="48" y="20" font-size="11" font-weight="700" fill="#2E2318">R(t)</text>'
            '<text x="318" y="170" font-size="11" font-weight="700" fill="#2E2318">t</text>'
            '<text x="200" y="56" font-size="10" font-weight="600" fill="#1F4A23">High S</text>'
            '<text x="190" y="132" font-size="10" font-weight="600" fill="#C85A32">Low S</text>'
            "</svg>"
        )
        points_js = "const pts=[[42,36],[112,56],[208,82],[312,104]];"
    else:
        diagram_svg = (
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 190" role="img">'
            '<rect x="0" y="0" width="360" height="190" rx="12" fill="#FFFDF9" stroke="#DDD4C3" stroke-width="1.5"/>'
            '<rect id="n0" x="18" y="68" width="70" height="54" rx="10" fill="#E8EFE6" stroke="#1F4A23" stroke-width="2"/>'
            '<rect id="n1" x="108" y="68" width="70" height="54" rx="10" fill="#FFFDF9" stroke="#1D4D4F" stroke-width="2"/>'
            '<rect id="n2" x="198" y="68" width="70" height="54" rx="10" fill="#FFFDF9" stroke="#C85A32" stroke-width="2"/>'
            '<rect id="n3" x="288" y="68" width="54" height="54" rx="10" fill="#FFFDF9" stroke="#E8B655" stroke-width="2"/>'
            '<line x1="88" y1="95" x2="108" y2="95" stroke="#2E2318" stroke-width="2"/>'
            '<line x1="178" y1="95" x2="198" y2="95" stroke="#2E2318" stroke-width="2"/>'
            '<line x1="268" y1="95" x2="288" y2="95" stroke="#2E2318" stroke-width="2"/>'
            '<circle id="marker" cx="53" cy="52" r="7" fill="#E8B655" stroke="#2E2318" stroke-width="2"/>'
            '<text x="53" y="99" text-anchor="middle" font-size="11" font-weight="700" fill="#2E2318">In</text>'
            '<text x="143" y="99" text-anchor="middle" font-size="11" font-weight="700" fill="#2E2318">Op</text>'
            '<text x="233" y="99" text-anchor="middle" font-size="11" font-weight="700" fill="#2E2318">Wt</text>'
            '<text x="315" y="99" text-anchor="middle" font-size="11" font-weight="700" fill="#2E2318">Out</text>'
            "</svg>"
        )
        points_js = "const pts=[[53,52],[143,52],[233,52],[315,52]];"

    raw = (
        f'<style>'
        f'.wrap{{display:flex;flex-direction:column;gap:10px;text-align:{text_align};}}'
        f'.eq{{font-family:ui-monospace,Menlo,monospace;font-size:13px;font-weight:700;color:#1F4A23;'
        f'background:#E8EFE6;padding:6px 10px;border-radius:8px;overflow-wrap:anywhere;}}'
        f'.bar{{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;}}'
        f'.btns{{display:flex;gap:6px;}}'
        f'button{{border:1px solid #1F4A23;background:#FFFDF9;color:#2E2318;border-radius:999px;'
        f'padding:6px 12px;font-size:12px;font-weight:700;cursor:pointer;}}'
        f'button.primary{{background:#1F4A23;color:#FFFDF9;}}'
        f'#step-counter{{font-size:11.5px;font-weight:700;color:#6E6354;}}'
        f'#step-caption{{font-size:13px;line-height:1.5;color:#2E2318;background:#FFFDF9;'
        f'border:1px solid #DDD4C3;border-radius:10px;padding:9px 11px;min-height:48px;}}'
        f'.ctx{{font-size:11px;color:#6E6354;}}'
        f'</style>'
        f'<div class="wrap" id="sim-root" data-step="0">'
        f'<div class="eq">{eq_safe}</div>'
        f'{diagram_svg}'
        f'<div class="bar">'
        f'<div class="btns">'
        f'<button id="btn-prev" type="button"></button>'
        f'<button id="btn-play" class="primary" type="button"></button>'
        f'<button id="btn-next" type="button"></button>'
        f'</div>'
        f'<span id="step-counter"></span>'
        f'</div>'
        f'<div id="step-caption"></div>'
        + (f'<div class="ctx">{ctx_short}</div>' if ctx_short else "")
        + f'</div>'
        f'<script>'
        f'const steps={steps_json};const labels={labels_json};{points_js}'
        f'let i=0,timer=null;'
        f'const root=document.getElementById("sim-root");'
        f'const marker=document.getElementById("marker");'
        f'const cap=document.getElementById("step-caption");'
        f'const cnt=document.getElementById("step-counter");'
        f'const bp=document.getElementById("btn-play");'
        f'document.getElementById("btn-prev").textContent="◀ "+labels.prev;'
        f'document.getElementById("btn-next").textContent=labels.next+" ▶";'
        f'function render(){{'
        f'root.setAttribute("data-step",String(i));'
        f'marker.setAttribute("cx",String(pts[i][0]));'
        f'marker.setAttribute("cy",String(pts[i][1]));'
        f'cnt.textContent=labels.step_word+" "+(i+1)+" / "+steps.length;'
        f'cap.textContent=steps[i];'
        f'bp.textContent=timer?("❚❚ "+labels.pause):("▶ "+labels.play);'
        f'}}'
        f'document.getElementById("btn-prev").onclick=()=>{{i=(i-1+steps.length)%steps.length;render();}};'
        f'document.getElementById("btn-next").onclick=()=>{{i=(i+1)%steps.length;render();}};'
        f'bp.onclick=()=>{{if(timer){{clearInterval(timer);timer=null;}}else{{timer=setInterval(()=>{{i=(i+1)%steps.length;render();}},1800);}}render();}};'
        f'render();'
        f'</script>'
    )
    return sanitize_and_wrap_simulation_html(
        raw, title=labels.get("title", "Conceptual Flow"), language=language, rtl=rtl
    )


class SimulationService:
    """Generates, sanitizes, and caches interactive HTML+SVG+JS diagram simulations."""

    def __init__(
        self,
        storage_dir: Path,
        *,
        api_key: str | None = None,
        is_live: bool = False,
        base_url: str = SARVAM_API_BASE,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self.storage_dir = Path(storage_dir)
        self._api_key = (api_key or "").strip()
        self._is_live = is_live
        self._base_url = base_url.rstrip("/")
        self._transport = transport
        self._prism_cache: dict[tuple[str, str], tuple[bool, float]] = {}

    def _headers(self) -> dict[str, str]:
        return {
            "api-subscription-key": self._api_key,
            "Content-Type": "application/json",
        }

    def _cache_path(self, document_id: str, block_id: str, language: str) -> Path:
        safe_doc = re.sub(r"[^a-zA-Z0-9_-]", "", document_id) or "doc"
        safe_blk = re.sub(r"[^a-zA-Z0-9_-]", "", block_id) or "blk"
        safe_lang = re.sub(r"[^a-zA-Z0-9_-]", "", language.lower()) or "en"
        path = self.storage_dir / "documents" / safe_doc / "simulations" / f"{safe_blk}_{safe_lang}.json"
        path.parent.mkdir(parents=True, exist_ok=True)
        return path

    async def should_simulate_block(
        self,
        document_id: str,
        block: ContentBlock,
        context_text: str,
    ) -> tuple[bool, float | None]:
        """On-demand Sarvam Prism text-only check whether a block benefits from animation."""
        if block.type == "equation":
            default_yes = True
        else:
            default_yes = block.type in {"figure", "table"}

        cache_key = (document_id, block.block_id)
        if cache_key in self._prism_cache:
            return self._prism_cache[cache_key]

        if not self._is_live or not self._api_key:
            return (default_yes, None)

        state_text = f"type={block.type}\n{block.text}\n{context_text}"[:4000]
        try:
            async with httpx.AsyncClient(timeout=15.0, transport=self._transport) as client:
                resp = await client.post(
                    f"{self._base_url}/v2/systemone",
                    headers=self._headers(),
                    json={
                        "model": "sarvam-prism",
                        "state": state_text,
                        "questions": {
                            "worth_simulating": {
                                "type": "noul",
                                "instructions": (
                                    "Does this technical passage, formula, or figure describe a conceptual flow, "
                                    "mathematical curve, mechanism, or architecture worth illustrating as an interactive diagram?"
                                ),
                            }
                        },
                    },
                )
                resp.raise_for_status()
                prob = float(resp.json()["answers"]["worth_simulating"]["noul"])
            result = (prob >= 0.45 or default_yes, round(prob, 4))
            self._prism_cache[cache_key] = result
            return result
        except Exception as exc:
            logger.warning("Sarvam Prism simulation check failed for %s (%s); defaulting=%s.", block.block_id, exc, default_yes)
            return (default_yes, None)

    def _build_prompt(
        self,
        *,
        block: ContentBlock,
        context_text: str,
        language: str,
        rtl: bool,
        retry_error: str | None = None,
    ) -> str:
        lang_desc = _LANG_LABELS.get(language, language)
        rtl_note = "Use dir='rtl' and right-align captions and labels." if rtl else "Use dir='ltr'."
        retry_note = (
            f"\nPREVIOUS ATTEMPT FAILED VALIDATION ({retry_error}). Fix this strictly."
            if retry_error
            else ""
        )
        return (
            f"Build ONE self-contained interactive HTML+SVG+JS diagram simulation for this research-paper block.\n"
            f"Block type: {block.type}\n"
            f"Block text: {block.text[:1200]}\n"
            f"Surrounding context: {context_text[:1400]}\n"
            f"Output language for ALL visible titles, SVG labels, button text, and step captions: {lang_desc}. {rtl_note}\n"
            "VISUAL PALETTE (Akshara Storybook Forest — match exactly, NO neon, NO blue/purple gradients):\n"
            "- Page background: #FAF6EE\n"
            "- Card surface: #FFFDF9\n"
            "- Border: #DDD4C3\n"
            "- Primary ink: #2E2318\n"
            "- Muted ink: #6E6354\n"
            "- Forest green primary accent: #1F4A23\n"
            "- Teal secondary accent: #1D4D4F\n"
            "- Honey gold highlight: #E8B655\n"
            "- Terracotta accent: #C85A32\n"
            "- Sage wash: #E8EFE6\n"
            "REQUIREMENTS:\n"
            "1. Responsive mobile-first 390px width (`width:100%`, zero horizontal overflow). "
            "Use `<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 360 210\" style=\"width:100%;height:auto;\">` "
            "with meaningful geometric shapes, axes/nodes, and live animated highlight marker.\n"
            "2. Include working inline JS controls: Play/Pause button (`id=\"btn-play\"`), "
            "Step Back button (`id=\"btn-prev\"`), Step Next button (`id=\"btn-next\"`), "
            "step counter (`id=\"step-counter\"`, e.g., `1 / 4`), and concise step caption (`id=\"step-caption\"`). "
            "Include 4 clear interactive steps (update `data-step` on root when step changes) plus any formula parameter slider if helpful.\n"
            "3. Strictly self-contained: NO external URLs (`http://`, `https://`, `//`), NO `<script src>`, NO `<link>`, "
            "NO `<img>`, NO `@import`, NO `fetch`, NO `XMLHttpRequest`, NO `WebSocket`, NO `localStorage`, NO `window.parent`.\n"
            "4. Return raw HTML snippet only (optional `<style>` + `<div>...<svg>...</svg>...</div>` + `<script>...</script>`). "
            "No markdown fences, no commentary outside HTML."
            f"{retry_note}"
        )

    async def _call_model(
        self,
        client: httpx.AsyncClient,
        *,
        endpoint: str,
        model: str,
        reasoning_effort: str | None,
        prompt: str,
    ) -> str:
        payload: dict[str, Any] = {
            "model": model,
            "max_tokens": 16384 if endpoint.startswith("/v2") else 8192,
            "reasoning_effort": reasoning_effort,
            "messages": [
                {
                    "role": "system",
                    "content": (
                        "You build calm editorial interactive SVG simulations for scientific papers. "
                        "Reply with self-contained HTML+SVG+JS only. No markdown fences, no external URLs, "
                        "no network calls, no commentary."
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
            raise RuntimeError(f"HTTP {resp.status_code} from {endpoint} ({model}): {resp.text[:240]}")
        choice = resp.json()["choices"][0]
        finish_reason = choice.get("finish_reason")
        content = choice["message"].get("content") or ""
        if not str(content).strip():
            raise ValueError(f"{model} returned blank/null simulation output (finish_reason={finish_reason}).")
        return str(content)

    async def generate_simulation(
        self,
        *,
        document_id: str,
        block: ContentBlock,
        context_text: str,
        language: str,
    ) -> SimulateBlockResponse:
        bcp47 = resolve_bcp47(language, TRANSLATE_BCP47, endpoint="Simulation")
        norm_lang = language.strip().lower().replace("_", "-").split("-")[0]
        if norm_lang == "od":
            norm_lang = "or"
        rtl = norm_lang in _RTL_LANGS
        title = f"{block.type.capitalize()} Simulation · {block.block_id}"

        cache_file = self._cache_path(document_id, block.block_id, norm_lang)
        if cache_file.is_file():
            try:
                t_cache = time.monotonic()
                cached_data = json.loads(cache_file.read_text("utf-8"))
                cached_data["cached"] = True
                cached_data["latency_ms"] = max(1, int((time.monotonic() - t_cache) * 1000))
                return SimulateBlockResponse.model_validate(cached_data)
            except Exception as exc:
                logger.warning("Ignoring corrupt simulation cache %s (%s).", cache_file, exc)

        t0 = time.monotonic()
        should_sim, prism_prob = await self.should_simulate_block(document_id, block, context_text)

        if self._is_live and self._api_key:
            attempts = [
                ("/v2/chat/completions", SIMULATION_MODEL, "low"),
                ("/v2/chat/completions", SIMULATION_MODEL, "low"),
                ("/v1/chat/completions", SIMULATION_FALLBACK_MODEL, None),
            ]
            last_err: Exception | None = None
            skip_primary = False
            async with httpx.AsyncClient(timeout=90.0, transport=self._transport) as client:
                for idx, (endpoint, model, effort) in enumerate(attempts):
                    if skip_primary and model == SIMULATION_MODEL:
                        continue
                    retry_reason = str(last_err)[:180] if idx > 0 and last_err else None
                    prompt = self._build_prompt(
                        block=block,
                        context_text=context_text,
                        language=norm_lang,
                        rtl=rtl,
                        retry_error=retry_reason,
                    )
                    try:
                        raw = await self._call_model(
                            client,
                            endpoint=endpoint,
                            model=model,
                            reasoning_effort=effort,
                            prompt=prompt,
                        )
                        wrapped = sanitize_and_wrap_simulation_html(
                            raw, title=title, language=norm_lang, rtl=rtl
                        )
                        result = SimulateBlockResponse(
                            document_id=document_id,
                            block_id=block.block_id,
                            language=norm_lang,
                            bcp47=bcp47,
                            rtl=rtl,
                            should_simulate=should_sim,
                            prism_probability=prism_prob,
                            title=title,
                            html=wrapped,
                            provider=model,
                            cached=False,
                            fallback_used=False,
                            latency_ms=int((time.monotonic() - t0) * 1000),
                            note=None,
                        )
                        cache_file.write_text(result.model_dump_json(), encoding="utf-8")
                        return result
                    except Exception as exc:
                        last_err = exc
                        msg = str(exc)
                        if model == SIMULATION_MODEL and any(
                            code in msg for code in ("HTTP 404", "HTTP 401", "HTTP 403")
                        ):
                            skip_primary = True
                        logger.warning(
                            "Simulation model '%s' attempt %d failed for %s/%s (%s).",
                            model,
                            idx + 1,
                            document_id,
                            block.block_id,
                            exc,
                        )

            fallback_html = build_fallback_simulation_html(
                equation=block.text,
                context=context_text,
                language=norm_lang,
                rtl=rtl,
            )
            return SimulateBlockResponse(
                document_id=document_id,
                block_id=block.block_id,
                language=norm_lang,
                bcp47=bcp47,
                rtl=rtl,
                should_simulate=should_sim,
                prism_probability=prism_prob,
                title=title,
                html=fallback_html,
                provider="offline-fallback",
                cached=False,
                fallback_used=True,
                latency_ms=int((time.monotonic() - t0) * 1000),
                note=f"Live simulation failed ({str(last_err)[:140]}); served interactive fallback.",
            )

        # Mock / offline preview mode (deterministic, zero external calls)
        fallback_html = build_fallback_simulation_html(
            equation=block.text,
            context=context_text,
            language=norm_lang,
            rtl=rtl,
        )
        result = SimulateBlockResponse(
            document_id=document_id,
            block_id=block.block_id,
            language=norm_lang,
            bcp47=bcp47,
            rtl=rtl,
            should_simulate=should_sim,
            prism_probability=prism_prob,
            title=title,
            html=fallback_html,
            provider="offline-fallback",
            cached=False,
            fallback_used=False,
            latency_ms=int((time.monotonic() - t0) * 1000),
            note="Offline preview — set SARVAM_API_KEY in live mode for AI-generated simulations.",
        )
        cache_file.write_text(result.model_dump_json(), encoding="utf-8")
        return result
