from __future__ import annotations

from core.config import ProviderSettings, get_provider_settings
from providers.base import (
    AlignmentSpan,
    EmbeddingProvider,
    ImageProvider,
    LLMProvider,
    STTProvider,
    TTSProvider,
    VisionOCRProvider,
)
from providers.flux import FluxImageProvider
from providers.gemini import GeminiProvider
from providers.groq import GroqProvider
from providers.mock import (
    MockEmbeddingProvider,
    MockImageProvider,
    MockLLMProvider,
    MockSTTProvider,
    MockTTSProvider,
    MockVisionOCRProvider,
)
from providers.sarvam import SarvamProvider

INDIC_LANGUAGE_CODES: frozenset[str] = frozenset(
    {
        "hi",
        "bn",
        "ta",
        "te",
        "mr",
        "gu",
        "kn",
        "ml",
        "pa",
        "or",
        "sa",
        "hi-en",
        "en-hi",
        "enhi",
    }
)


def is_indic_language(language: str | None) -> bool:
    if not language:
        return False
    norm = language.strip().lower().replace("_", "-")
    if norm in INDIC_LANGUAGE_CODES:
        return True
    base = norm.split("-")[0]
    return base in INDIC_LANGUAGE_CODES


class LanguageRoutingTTSProvider:
    """Routes Indic languages and code-mixed `hi-en` to indic_provider, all else to global_provider."""

    provider_name = "tts-router"

    def __init__(self, *, indic_provider: TTSProvider, global_provider: TTSProvider) -> None:
        self.indic_provider = indic_provider
        self.global_provider = global_provider

    def select_provider(self, language: str) -> TTSProvider:
        return self.indic_provider if is_indic_language(language) else self.global_provider

    async def synthesize_sentences(
        self,
        sentences: list[str],
        language: str,
        voice_id: str | None = None,
    ) -> tuple[bytes, list[AlignmentSpan]]:
        provider = self.select_provider(language)
        return await provider.synthesize_sentences(sentences, language=language, voice_id=voice_id)


class LanguageRoutingSTTProvider:
    """Routes Indic languages and code-mixed `hi-en` to indic_provider, all else to global_provider."""

    provider_name = "stt-router"

    def __init__(self, *, indic_provider: STTProvider, global_provider: STTProvider) -> None:
        self.indic_provider = indic_provider
        self.global_provider = global_provider

    def select_provider(self, language_hint: str | None) -> STTProvider:
        return self.indic_provider if is_indic_language(language_hint) else self.global_provider

    async def transcribe(
        self,
        audio_bytes: bytes,
        language_hint: str | None = None,
    ) -> str:
        provider = self.select_provider(language_hint)
        return await provider.transcribe(audio_bytes, language_hint=language_hint)


def build_llm_provider(settings: ProviderSettings | None = None) -> LLMProvider:
    cfg = settings or get_provider_settings()
    if cfg.akshara_provider_mode == "mock" or cfg.llm_provider == "mock":
        return MockLLMProvider()
    if cfg.llm_provider == "gemini" and cfg.gemini_api_key:
        return GeminiProvider(api_key=cfg.gemini_api_key)
    if cfg.llm_provider == "groq" and cfg.groq_api_key:
        return GroqProvider(api_key=cfg.groq_api_key)
    return MockLLMProvider()


def build_vision_ocr_provider(settings: ProviderSettings | None = None) -> VisionOCRProvider:
    cfg = settings or get_provider_settings()
    if cfg.akshara_provider_mode == "mock":
        return MockVisionOCRProvider()
    if cfg.gemini_api_key:
        return GeminiProvider(api_key=cfg.gemini_api_key)
    return MockVisionOCRProvider()


def build_image_provider(settings: ProviderSettings | None = None) -> ImageProvider:
    cfg = settings or get_provider_settings()
    if cfg.akshara_provider_mode == "mock" or cfg.image_provider == "mock":
        return MockImageProvider()
    if cfg.image_provider == "flux" and cfg.flux_api_key:
        return FluxImageProvider(api_key=cfg.flux_api_key)
    if cfg.image_provider == "gemini" and cfg.gemini_api_key:
        return GeminiProvider(api_key=cfg.gemini_api_key)
    return MockImageProvider()


def build_tts_router(settings: ProviderSettings | None = None) -> LanguageRoutingTTSProvider:
    cfg = settings or get_provider_settings()
    if cfg.akshara_provider_mode == "mock":
        return LanguageRoutingTTSProvider(
            indic_provider=MockTTSProvider(provider_name="mock-tts-indic"),
            global_provider=MockTTSProvider(provider_name="mock-tts-global"),
        )

    indic: TTSProvider = (
        SarvamProvider(api_key=cfg.sarvam_api_key)
        if cfg.tts_indic_provider == "sarvam" and cfg.sarvam_api_key
        else MockTTSProvider(provider_name="mock-tts-indic")
    )
    # Global fallback supports mock until Cartesia/ElevenLabs live keys are wired.
    global_provider: TTSProvider = MockTTSProvider(
        provider_name=f"global-{cfg.tts_global_provider}"
    )
    return LanguageRoutingTTSProvider(indic_provider=indic, global_provider=global_provider)


def build_stt_router(settings: ProviderSettings | None = None) -> LanguageRoutingSTTProvider:
    cfg = settings or get_provider_settings()
    if cfg.akshara_provider_mode == "mock":
        return LanguageRoutingSTTProvider(
            indic_provider=MockSTTProvider(provider_name="mock-stt-indic"),
            global_provider=MockSTTProvider(provider_name="mock-stt-global"),
        )

    indic: STTProvider = (
        SarvamProvider(api_key=cfg.sarvam_api_key)
        if cfg.stt_provider == "sarvam" and cfg.sarvam_api_key
        else MockSTTProvider(provider_name="mock-stt-indic")
    )
    global_provider: STTProvider = (
        GroqProvider(api_key=cfg.groq_api_key)
        if cfg.groq_api_key
        else MockSTTProvider(provider_name="mock-stt-global")
    )
    return LanguageRoutingSTTProvider(indic_provider=indic, global_provider=global_provider)


def build_embedding_provider(settings: ProviderSettings | None = None) -> EmbeddingProvider:
    cfg = settings or get_provider_settings()
    if cfg.akshara_provider_mode == "mock":
        return MockEmbeddingProvider()
    if cfg.gemini_api_key:
        return GeminiProvider(api_key=cfg.gemini_api_key)
    return MockEmbeddingProvider()
