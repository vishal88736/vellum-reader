from __future__ import annotations

import asyncio
import io
import json
from pathlib import Path

import httpx
import pytest
from PIL import Image
from pydantic import BaseModel

from core.config import Settings
from providers.router import build_provider_registry
from providers.sarvam import SarvamProvider
from providers.sarvam_svg import (
    DEFAULT_COMIC_SVG_MODEL,
    SarvamSVGComicRenderer,
    sanitize_and_validate_svg,
    svg_to_webp_bytes,
)
from schemas.document import ContentBlock
from services.comic import (
    ComicGenerationPipeline,
    DeterministicComicScriptPlanner,
    ProviderComicImageGenerator,
)
from services.voice import FallbackSynthTTSProvider, VoicePipelineService

_RICH_SVG = """```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">
  <defs><linearGradient id="bg"><stop offset="0%" stop-color="#FAF6EE"/></linearGradient></defs>
  <rect x="0" y="0" width="800" height="500" fill="url(#bg)" onclick="alert(1)"/>
  <circle cx="400" cy="200" r="80" fill="#E8B655" stroke="#1A1916" stroke-width="4"/>
  <path d="M120 420 Q400 310 680 420 Z" fill="#1D4D4F" stroke="#1A1916" stroke-width="4"/>
  <script>alert("xss")</script>
  <text x="100" y="100">NO TEXT ALLOWED</text>
  <foreignObject x="0" y="0" width="100" height="100"><div/></foreignObject>
  <image href="https://evil.example/tracker.png" width="10" height="10"/>
  <a href="https://evil.example"><rect x="10" y="10" width="20" height="20"/></a>
</svg>
```"""


def test_sanitize_svg_strips_unsafe_and_text_tags_and_rasterizes_webp() -> None:
    cleaned = sanitize_and_validate_svg(_RICH_SVG)
    low = cleaned.lower()
    assert "<script" not in low
    assert "<text" not in low
    assert "<foreignobject" not in low
    assert "<image" not in low
    assert "onclick" not in low
    assert "evil.example" not in low
    assert "url(#bg)" in cleaned  # internal fragment reference preserved
    assert "#E8B655" in cleaned

    webp = svg_to_webp_bytes(cleaned)
    assert webp[:4] == b"RIFF" and webp[8:12] == b"WEBP"
    assert len(webp) > 500


@pytest.mark.parametrize(
    "bad_svg",
    [
        "<!DOCTYPE svg [<!ENTITY xxe SYSTEM 'file:///etc/passwd'>]><svg></svg>",
        "<svg><rect x='0' y='0' width='10' height='10'/></svg>",  # fewer than 2 shapes
        "<svg><rect x='0' y='0' width='10' height='10'/><path d='   '/></svg>",  # empty path doesn't count
        "no svg markup at all",
        "<svg><rect x='0' y='0'></svg>",  # malformed XML
    ],
)
def test_sanitize_svg_rejects_malicious_empty_or_malformed_inputs(bad_svg: str) -> None:
    with pytest.raises(ValueError):
        sanitize_and_validate_svg(bad_svg)


def test_sarvam_svg_renderer_uses_token_factory_and_falls_back_to_sarvam_105b() -> None:
    calls: list[dict] = []

    def handler_primary_ok(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        calls.append({"path": request.url.path, "body": body})
        return httpx.Response(200, json={"choices": [{"message": {"content": _RICH_SVG}}]})

    renderer = SarvamSVGComicRenderer(
        api_key="sk_sarvam",
        transport=httpx.MockTransport(handler_primary_ok),
    )
    out = asyncio.run(renderer.generate_panel("Calm library desk", "editorial_ink", "seed-1"))
    assert out[:4] == b"RIFF" and out[8:12] == b"WEBP"
    assert calls[0]["path"] == "/v2/chat/completions"
    assert calls[0]["body"]["model"] == DEFAULT_COMIC_SVG_MODEL
    assert calls[0]["body"]["reasoning_effort"] == "low"
    assert calls[0]["body"]["max_tokens"] == 16384

    # Fallback to sarvam-105b when primary Token Factory model returns 404
    fb_models: list[str] = []

    def handler_fallback(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        fb_models.append(body["model"])
        if body["model"] == DEFAULT_COMIC_SVG_MODEL:
            return httpx.Response(404, json={"error": "model not found"})
        return httpx.Response(200, json={"choices": [{"message": {"content": _RICH_SVG}}]})

    fb_renderer = SarvamSVGComicRenderer(
        api_key="sk_sarvam",
        transport=httpx.MockTransport(handler_fallback),
    )
    out_fb = asyncio.run(fb_renderer.generate_panel("Math diagram", "whiteboard", "seed-2"))
    assert out_fb[:4] == b"RIFF" and out_fb[8:12] == b"WEBP"
    assert fb_models == [DEFAULT_COMIC_SVG_MODEL, "sarvam-105b"]

    # Transient null/empty content on primary model retries ONLY the single panel on primary before fallback.
    retry_models: list[str] = []

    def handler_transient_null(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        retry_models.append(body["model"])
        if len(retry_models) == 1:
            return httpx.Response(200, json={"choices": [{"finish_reason": "length", "message": {"content": None}}]})
        return httpx.Response(200, json={"choices": [{"finish_reason": "stop", "message": {"content": _RICH_SVG}}]})

    retry_renderer = SarvamSVGComicRenderer(
        api_key="sk_sarvam",
        transport=httpx.MockTransport(handler_transient_null),
    )
    out_retry = asyncio.run(retry_renderer.generate_panel("Retry scene", "editorial_ink", "seed-3"))
    assert out_retry[:4] == b"RIFF" and out_retry[8:12] == b"WEBP"
    assert retry_models == [DEFAULT_COMIC_SVG_MODEL, DEFAULT_COMIC_SVG_MODEL]


def test_single_sarvam_key_registry_has_zero_warnings() -> None:
    cfg = Settings(
        _env_file=None,
        AKSHARA_PROVIDER_MODE="live",
        SARVAM_API_KEY="sk_only_sarvam",
    )
    reg = build_provider_registry(cfg)
    summary = reg.health_summary()
    assert summary["provider_mode"] == "live"
    assert summary["sarvam_configured"] is True
    assert summary["image_provider"] == "sarvam-svg"
    assert summary["tts_indic"] == "sarvam"
    assert summary["stt_indic"] == "sarvam"
    assert summary["ocr_provider"] == "sarvam"
    assert summary["warnings"] == []
    assert reg.tts_router.select_provider("en").provider_name == "sarvam"
    assert reg.tts_router.select_provider("hi-en").provider_name == "sarvam"
    assert reg.stt_router.select_provider("en").provider_name == "sarvam"
    assert reg.stt_router.select_provider("hi-en").provider_name == "sarvam"


def test_sarvam_conversations_and_prism_endpoints() -> None:
    seen: list[tuple[str, dict]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        seen.append((request.url.path, body))
        if request.url.path == "/v1/chat/completions":
            return httpx.Response(
                200,
                json={"choices": [{"message": {"content": '{"answer": "Hello from conversations"}'}}]},
            )
        if request.url.path == "/v2/systemone":
            prob = 0.91 if "breakthrough" in body["state"] else 0.22
            return httpx.Response(200, json={"answers": {"is_key_insight": {"type": "noul", "noul": prob}}})
        return httpx.Response(404)

    class _Reply(BaseModel):
        answer: str

    provider = SarvamProvider(api_key="sk_sarvam", transport=httpx.MockTransport(handler))
    parsed = asyncio.run(provider.generate_conversation_json("Hi", _Reply, "sys"))
    assert parsed.answer == "Hello from conversations"
    assert seen[0][0] == "/v1/chat/completions"
    assert seen[0][1]["model"] == "sarvam-105b-conversations"
    assert seen[0][1]["reasoning_effort"] is None

    flag_hi, prob_hi = asyncio.run(provider.classify_key_insight("A breakthrough equation shifts recall."))
    flag_lo, prob_lo = asyncio.run(provider.classify_key_insight("Table of contents."))
    assert flag_hi is True and prob_hi == pytest.approx(0.91)
    assert flag_lo is False and prob_lo == pytest.approx(0.22)
    assert seen[1][0] == "/v2/systemone"
    assert seen[1][1]["model"] == "sarvam-prism"
    assert seen[1][1]["questions"]["is_key_insight"]["type"] == "noul"


def test_comic_pipeline_uses_prism_and_ask_akshu_uses_conversations(tmp_path: Path) -> None:
    called_conv = False
    prism_calls: list[str] = []

    class StubSarvamLLM:
        provider_name = "sarvam"

        async def generate_json(self, prompt: str, schema, system_prompt: str = ""):
            _ = (prompt, system_prompt)
            raise AssertionError("ask_akshu should prefer generate_conversation_json")

        async def generate_conversation_json(self, prompt: str, schema, system_prompt: str = ""):
            nonlocal called_conv
            _ = (prompt, system_prompt)
            called_conv = True
            return schema.model_validate(
                {"answer_text": "Grounded via conversations model.", "cited_block_ids": ["ch01_p001"]}
            )

        async def classify_key_insight(self, text: str, *, threshold: float = 0.5) -> tuple[bool, float]:
            _ = threshold
            prism_calls.append(text)
            return (True, 0.88)

        def stream_text(self, prompt: str, context: str = ""):
            _ = (prompt, context)
            raise NotImplementedError

    class StubSvgImageProvider:
        provider_name = "sarvam-svg"

        async def generate_panel(
            self, scene_prompt: str, style_preset: str, continuity_seed: str, aspect_ratio: str = "4:3"
        ) -> bytes:
            _ = (scene_prompt, style_preset, continuity_seed, aspect_ratio)
            return svg_to_webp_bytes(sanitize_and_validate_svg(_RICH_SVG))

    blocks = [
        ContentBlock(
            block_id="ch01_p001",
            chapter_index=0,
            page_number=1,
            type="paragraph",
            text="Ordinary prose turned pivotal by Prism scoring.",
        )
    ]

    comic_pipe = ComicGenerationPipeline(
        tmp_path / "comic",
        script_planner=DeterministicComicScriptPlanner(),
        image_generator=ProviderComicImageGenerator(StubSvgImageProvider(), is_live=True),
        insight_classifier=StubSarvamLLM(),
        is_live=True,
    )
    chapter = comic_pipe.generate_chapter(
        document_id="doc_s",
        document_title="Prism Test",
        chapter_index=0,
        blocks=blocks,
        style="editorial_ink",
        target_language="en",
        max_panels=1,
    )
    assert prism_calls
    assert chapter.panels[0].is_twist_or_key_insight is True

    voice_pipe = VoicePipelineService(
        tmp_path / "voice",
        tts_provider=FallbackSynthTTSProvider(),
        llm_provider=StubSarvamLLM(),
        is_live=True,
    )
    ans = voice_pipe.ask_akshu(
        document_id="doc_s",
        document_title="Prism Test",
        question="What does Prism scoring do?",
        active_block_id="ch01_p001",
        blocks=blocks,
        language="en",
    )
    assert called_conv is True
    assert ans.answer_text == "Grounded via conversations model."
    assert ans.cited_block_ids == ["ch01_p001"]


def test_comic_planner_prompt_includes_exact_schema_and_coerces_brackets() -> None:
    from services.comic import ProviderComicScriptPlanner

    captured_prompt = ""

    class StubPlannerLLM:
        provider_name = "sarvam"

        async def generate_json(self, prompt: str, schema, system_prompt: str = ""):
            nonlocal captured_prompt
            _ = system_prompt
            captured_prompt = prompt
            return schema.model_validate(
                {
                    "continuity_bible": {
                        "setting_style": "editorial ink",
                        "color_palette": ["FAF6EE", "bad"],
                        "entities": [{"name": "Reader", "palette_hex": "1D4D4F", "extra_key": "ignored"}],
                        "summary": "Calm library anchors.",
                    },
                    "panels": [
                        {
                            "panel_id": "ch01_panel_01",
                            "source_block_ids": ["[ch01_p001]"],
                            "scene_prompt": "Reader beside calm geometric desk.",
                            "caption": "Attention basics",
                            "dialogue": [{"speaker": "Guide", "line": "Start from the equation.", "tone": "warm"}],
                            "is_twist_or_key_insight": False,
                        }
                    ],
                }
            )

        def stream_text(self, prompt: str, context: str = ""):
            _ = (prompt, context)
            raise NotImplementedError

    blocks = [
        ContentBlock(
            block_id="ch01_p001",
            chapter_index=0,
            page_number=1,
            type="paragraph",
            text="Attention maps queries, keys, and values.",
        )
    ]
    planner = ProviderComicScriptPlanner(StubPlannerLLM(), is_live=True)
    script = planner.plan_chapter(
        document_title="Attention",
        chapter_index=0,
        blocks=blocks,
        style="editorial_ink",
        target_language="en",
        max_panels=2,
    )
    assert "setting_style" in captured_prompt
    assert "visual_description" in captured_prompt
    assert "source_block_ids" in captured_prompt
    assert planner.last_fallback_used is False
    assert script.continuity_bible.entities[0].palette_hex == "#1D4D4F"
    assert script.panels[0].source_block_ids == ["ch01_p001"]


def test_ask_akshu_preserves_adjacent_single_letter_definition_block(tmp_path: Path) -> None:
    captured_prompt = ""

    class StubConvLLM:
        provider_name = "sarvam"

        async def generate_json(self, prompt: str, schema, system_prompt: str = ""):
            _ = (prompt, schema, system_prompt)
            raise AssertionError("Should call generate_conversation_json")

        async def generate_conversation_json(self, prompt: str, schema, system_prompt: str = ""):
            nonlocal captured_prompt
            _ = system_prompt
            captured_prompt = prompt
            return schema.model_validate(
                {"answer_text": "Q is query, K is key, V is value.", "cited_block_ids": ["[ch01_p004]"]}
            )

        def stream_text(self, prompt: str, context: str = ""):
            _ = (prompt, context)
            raise NotImplementedError

    blocks = [
        ContentBlock(
            block_id="ch01_p003",
            chapter_index=0,
            page_number=1,
            type="heading",
            text="Attention(Q, K, V) = softmax(QK^T / sqrt(d_k))V",
        ),
        ContentBlock(
            block_id="ch01_p004",
            chapter_index=0,
            page_number=1,
            type="paragraph",
            text="Here Q is the query vector, K is the key vector, and V is the value vector.",
        ),
    ]
    voice_pipe = VoicePipelineService(
        tmp_path / "voice",
        tts_provider=FallbackSynthTTSProvider(),
        llm_provider=StubConvLLM(),
        is_live=True,
    )
    ans = voice_pipe.ask_akshu(
        document_id="doc_qkv",
        document_title="Attention",
        question="What do Q, K, and V mean in Attention?",
        active_block_id="ch01_p003",
        blocks=blocks,
        language="en",
    )
    assert "ch01_p004" in captured_prompt
    assert ans.cited_block_ids == ["ch01_p004"]
    assert ans.fallback_used is False


@pytest.mark.parametrize(
    ("style", "ratio", "canvas", "size"),
    [
        ("webtoon", "3:4", "600 800", (1200, 1600)),
        ("editorial_ink", "4:3", "800 600", (1600, 1200)),
        ("whiteboard", "4:3", "800 600", (1600, 1200)),
    ],
)
def test_comic_canvas_and_blank_retry(style, ratio, canvas, size):
    calls = []

    def handler(request):
        body = json.loads(request.content)
        calls.append(body["model"])
        assert f'viewBox="0 0 {canvas}"' in body["messages"][1]["content"]
        # A valid drawing with no visible shapes must trigger the second model.
        svg = (
            '<svg><rect width="100%" height="100%" fill="white"/><circle r="0"/></svg>'
            if len(calls) == 1 else _RICH_SVG
        )
        return httpx.Response(200, json={"choices": [{"message": {"content": svg}}]})

    renderer = SarvamSVGComicRenderer("test", transport=httpx.MockTransport(handler))
    result = asyncio.run(renderer.generate_panel("Sprouting seed", style, "chapter", ratio))
    assert calls == [DEFAULT_COMIC_SVG_MODEL, "sarvam-105b"]
    with Image.open(io.BytesIO(result)) as panel:
        assert panel.size == size
        assert panel.format == "WEBP"


def test_sarvam_explicit_language_mappings_and_chunked_translate():
    from providers.sarvam import STT_BCP47, TRANSLATE_BCP47, TTS_BCP47, resolve_bcp47

    assert resolve_bcp47("ur", TRANSLATE_BCP47, endpoint="translate") == "ur-IN"
    assert resolve_bcp47("as", TRANSLATE_BCP47, endpoint="translate") == "as-IN"
    assert resolve_bcp47("or", TRANSLATE_BCP47, endpoint="translate") == "od-IN"
    assert resolve_bcp47("or-IN", TRANSLATE_BCP47, endpoint="translate") == "od-IN"
    assert resolve_bcp47("sa", TRANSLATE_BCP47, endpoint="translate") == "sa-IN"
    assert resolve_bcp47("or", TTS_BCP47, endpoint="tts") == "od-IN"
    assert resolve_bcp47("or-IN", TTS_BCP47, endpoint="tts") == "od-IN"
    assert resolve_bcp47("ur", STT_BCP47, endpoint="stt") == "ur-IN"
    assert resolve_bcp47("as", STT_BCP47, endpoint="stt") == "as-IN"

    for bad in ("ur", "as", "ur-IN", "as-IN", "fr"):
        with pytest.raises(ValueError, match="Unsupported language"):
            resolve_bcp47(bad, TTS_BCP47, endpoint="tts")
    with pytest.raises(ValueError, match="Unsupported language"):
        resolve_bcp47("fr", TRANSLATE_BCP47, endpoint="translate")

    seen: list[dict] = []

    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        seen.append(body)
        return httpx.Response(200, json={"translated_text": f"t:{body['target_language_code']}:{len(body['input'])}"})

    provider = SarvamProvider(api_key="sk_test", transport=httpx.MockTransport(handler))
    long_text = " ".join(["reading"] * 350)  # >2700 chars
    out = asyncio.run(provider.translate_text(long_text, "en", "ur"))
    assert len(seen) >= 2
    assert all(req["target_language_code"] == "ur-IN" and len(req["input"]) <= 1800 for req in seen)
    assert "t:ur-IN:" in out

    with pytest.raises(ValueError, match="Unsupported language"):
        asyncio.run(provider.synthesize_sentences(["سلام"], "ur"))
