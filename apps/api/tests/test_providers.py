from __future__ import annotations

import asyncio

import pytest
from pydantic import BaseModel, ConfigDict, ValidationError

from core.config import ProviderSettings
from providers.base import (
    EmbeddingProvider,
    ImageProvider,
    LLMProvider,
    STTProvider,
    TTSProvider,
    VisionOCRProvider,
)
from providers.flux import FluxImageProvider, NEGATIVE_CONSTRAINT
from providers.mock import (
    MockEmbeddingProvider,
    MockImageProvider,
    MockLLMProvider,
    MockSTTProvider,
    MockTTSProvider,
    MockVisionOCRProvider,
)
from providers.router import (
    LanguageRoutingSTTProvider,
    LanguageRoutingTTSProvider,
    build_embedding_provider,
    build_image_provider,
    build_llm_provider,
    build_stt_router,
    build_tts_router,
    build_vision_ocr_provider,
    is_indic_language,
)


class StrictSampleSchema(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str
    score: int


def test_mock_providers_satisfy_all_six_protocols_and_execute() -> None:
    async def _run() -> None:
        llm = MockLLMProvider(canned_json={"title": "Akshara", "score": 99})
        ocr = MockVisionOCRProvider()
        img = MockImageProvider()
        tts = MockTTSProvider()
        stt = MockSTTProvider()
        emb = MockEmbeddingProvider()

        assert isinstance(llm, LLMProvider)
        assert isinstance(ocr, VisionOCRProvider)
        assert isinstance(img, ImageProvider)
        assert isinstance(tts, TTSProvider)
        assert isinstance(stt, STTProvider)
        assert isinstance(emb, EmbeddingProvider)

        parsed = await llm.generate_json("give json", StrictSampleSchema, "system")
        assert parsed.title == "Akshara" and parsed.score == 99

        chunks = [c async for c in llm.stream_text("What is Akshara?", "context text")]
        assert "".join(chunks).strip().startswith("Grounded mock reply")

        blocks = await ocr.extract_page_blocks(b"png", hint_language="hi")
        assert blocks and "अक्षर" in blocks[0].text

        panel_bytes = await img.generate_panel("Calm library scene", "editorial_ink", "seed-1")
        assert panel_bytes[:4] == b"RIFF" and panel_bytes[8:12] == b"WEBP"
        assert img.last_prompt is not None and NEGATIVE_CONSTRAINT in img.last_prompt

        wav_bytes, spans = await tts.synthesize_sentences(["Hello.", "World."], language="en")
        assert wav_bytes[:4] == b"RIFF" and wav_bytes[8:12] == b"WAVE"
        assert len(spans) == 2 and spans[1].start_ms == spans[0].end_ms

        transcript = await stt.transcribe(wav_bytes, language_hint="hi")
        assert "अक्षर" in transcript

        vectors = await emb.embed_texts(["alpha", "beta"])
        assert len(vectors) == 2 and len(vectors[0]) == 64

    asyncio.run(_run())


def test_generate_json_strict_pydantic_validation_rejects_bad_payloads() -> None:
    async def _run() -> None:
        bad_type = MockLLMProvider(canned_json={"title": "Akshara", "score": "not-an-int"})
        with pytest.raises(ValidationError):
            await bad_type.generate_json("prompt", StrictSampleSchema)

        extra_field = MockLLMProvider(canned_json={"title": "Ok", "score": 10, "extra": True})
        with pytest.raises(ValidationError):
            await extra_field.generate_json("prompt", StrictSampleSchema)

    asyncio.run(_run())


def test_flux_enforces_strictly_no_text_negative_constraint() -> None:
    flux = FluxImageProvider(api_key="dummy-key")
    prompt = flux.build_constrained_prompt("Reader in a teal coat holding a book", "editorial_ink")
    assert NEGATIVE_CONSTRAINT in prompt
    assert "editorial_ink" in prompt


@pytest.mark.parametrize(
    "lang",
    ["hi", "bn", "ta", "te", "mr", "gu", "kn", "ml", "pa", "or", "sa", "hi-en", "hi-IN", "en-hi"],
)
def test_router_sends_indic_and_codemix_to_indic_provider(lang: str) -> None:
    assert is_indic_language(lang) is True
    indic_tts = MockTTSProvider(provider_name="indic-sarvam")
    global_tts = MockTTSProvider(provider_name="global-cartesia")
    tts_router = LanguageRoutingTTSProvider(indic_provider=indic_tts, global_provider=global_tts)
    assert tts_router.select_provider(lang).provider_name == "indic-sarvam"

    indic_stt = MockSTTProvider(provider_name="indic-saarika")
    global_stt = MockSTTProvider(provider_name="global-groq")
    stt_router = LanguageRoutingSTTProvider(indic_provider=indic_stt, global_provider=global_stt)
    assert stt_router.select_provider(lang).provider_name == "indic-saarika"


@pytest.mark.parametrize("lang", ["en", "fr", "es", "de", "ja"])
def test_router_falls_back_to_global_provider_for_non_indic(lang: str) -> None:
    assert is_indic_language(lang) is False
    tts_router = LanguageRoutingTTSProvider(
        indic_provider=MockTTSProvider(provider_name="indic-sarvam"),
        global_provider=MockTTSProvider(provider_name="global-cartesia"),
    )
    assert tts_router.select_provider(lang).provider_name == "global-cartesia"

    stt_router = LanguageRoutingSTTProvider(
        indic_provider=MockSTTProvider(provider_name="indic-saarika"),
        global_provider=MockSTTProvider(provider_name="global-groq"),
    )
    assert stt_router.select_provider(lang).provider_name == "global-groq"


def test_provider_settings_mock_mode_builds_all_factories() -> None:
    settings = ProviderSettings(
        AKSHARA_PROVIDER_MODE="mock",
        LLM_PROVIDER="gemini",
        IMAGE_PROVIDER="flux",
        TTS_INDIC_PROVIDER="sarvam",
        TTS_GLOBAL_PROVIDER="cartesia",
        STT_PROVIDER="sarvam",
    )
    assert build_llm_provider(settings).provider_name == "mock-llm"
    assert build_vision_ocr_provider(settings).provider_name == "mock-ocr"
    assert build_image_provider(settings).provider_name == "mock-image"
    assert build_tts_router(settings).select_provider("hi").provider_name == "mock-tts-indic"
    assert build_stt_router(settings).select_provider("en").provider_name == "mock-stt-global"
    assert build_embedding_provider(settings).provider_name == "mock-embeddings"
