from __future__ import annotations

from dataclasses import dataclass, field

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
from providers.cloudflare import CloudflareImageProvider
from providers.color_comic import ColorComicProvider
from providers.flux import FalImageProvider, FluxImageProvider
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
from providers.sarvam_svg import SarvamSVGComicRenderer
from providers.tts_global import CartesiaTTSProvider, ElevenLabsTTSProvider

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


@dataclass
class ProviderRegistry:
    """Unified runtime bundle of configured AI providers injected into FastAPI app.state."""

    settings: ProviderSettings
    llm: LLMProvider
    ocr: VisionOCRProvider
    image: ImageProvider
    tts_router: LanguageRoutingTTSProvider
    stt_router: LanguageRoutingSTTProvider
    embeddings: EmbeddingProvider
    translator: SarvamProvider | None
    warnings: list[str] = field(default_factory=list)

    def health_summary(self) -> dict[str, object]:
        return {
            "provider_mode": self.settings.akshara_provider_mode,
            "sarvam_configured": bool(self.settings.sarvam_api_key),
            "image_provider": self.image.provider_name,
            "tts_indic": self.tts_router.indic_provider.provider_name,
            "stt_indic": self.stt_router.indic_provider.provider_name,
            "ocr_provider": self.ocr.provider_name,
            "warnings": list(self.warnings),
        }


def build_llm_provider(settings: ProviderSettings | None = None) -> LLMProvider:
    cfg = settings or get_provider_settings()
    if cfg.akshara_provider_mode == "mock" or cfg.llm_provider == "mock":
        return MockLLMProvider()
    if cfg.llm_provider == "sarvam" and cfg.sarvam_api_key:
        return SarvamProvider(api_key=cfg.sarvam_api_key)
    if cfg.llm_provider == "gemini" and cfg.gemini_api_key:
        return GeminiProvider(api_key=cfg.gemini_api_key)
    if cfg.llm_provider == "groq" and cfg.groq_api_key:
        return GroqProvider(api_key=cfg.groq_api_key)
    if cfg.sarvam_api_key:
        return SarvamProvider(api_key=cfg.sarvam_api_key)
    return MockLLMProvider()


def build_vision_ocr_provider(settings: ProviderSettings | None = None) -> VisionOCRProvider:
    cfg = settings or get_provider_settings()
    if cfg.akshara_provider_mode == "mock":
        return MockVisionOCRProvider()
    if cfg.sarvam_api_key:
        return SarvamProvider(api_key=cfg.sarvam_api_key)
    if cfg.gemini_api_key:
        return GeminiProvider(api_key=cfg.gemini_api_key)
    return MockVisionOCRProvider()


def build_image_provider(settings: ProviderSettings | None = None) -> ImageProvider:
    cfg = settings or get_provider_settings()
    if cfg.akshara_provider_mode == "mock" or cfg.image_provider == "mock":
        return MockImageProvider()
    if cfg.image_provider == "cloudflare":
        return CloudflareImageProvider(cfg.cloudflare_account_id, cfg.cloudflare_api_token)
    if cfg.image_provider == "openai":
        return ColorComicProvider(cfg.comic_image_key or "")
    if cfg.image_provider == "sarvam-svg" and cfg.sarvam_api_key:
        return SarvamSVGComicRenderer(
            api_key=cfg.sarvam_api_key,
            model=cfg.sarvam_comic_svg_model,
        )
    if cfg.image_provider == "flux" and cfg.bfl_api_key:
        return FluxImageProvider(api_key=cfg.bfl_api_key)
    if cfg.image_provider == "fal" and cfg.fal_key:
        return FalImageProvider(api_key=cfg.fal_key)
    if cfg.image_provider == "gemini" and cfg.gemini_api_key:
        return GeminiProvider(api_key=cfg.gemini_api_key)
    if cfg.sarvam_api_key:
        # 100% Sarvam single-key fallback when no external image key is supplied.
        return SarvamSVGComicRenderer(
            api_key=cfg.sarvam_api_key,
            model=cfg.sarvam_comic_svg_model,
        )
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

    global_provider: TTSProvider
    if cfg.tts_global_provider == "cartesia" and cfg.cartesia_api_key:
        global_provider = CartesiaTTSProvider(api_key=cfg.cartesia_api_key)
    elif cfg.tts_global_provider == "elevenlabs" and cfg.elevenlabs_api_key:
        global_provider = ElevenLabsTTSProvider(api_key=cfg.elevenlabs_api_key)
    elif cfg.sarvam_api_key:
        # Clean live fallback: Sarvam Bulbul v4 Flash covers en-IN naturally.
        global_provider = SarvamProvider(api_key=cfg.sarvam_api_key)
    else:
        global_provider = MockTTSProvider(provider_name=f"global-{cfg.tts_global_provider}")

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
        else (
            SarvamProvider(api_key=cfg.sarvam_api_key)
            if cfg.sarvam_api_key
            else MockSTTProvider(provider_name="mock-stt-global")
        )
    )
    return LanguageRoutingSTTProvider(indic_provider=indic, global_provider=global_provider)


def build_embedding_provider(settings: ProviderSettings | None = None) -> EmbeddingProvider:
    cfg = settings or get_provider_settings()
    if cfg.akshara_provider_mode == "mock":
        return MockEmbeddingProvider()
    if cfg.sarvam_api_key:
        return SarvamProvider(api_key=cfg.sarvam_api_key)
    if cfg.gemini_api_key:
        return GeminiProvider(api_key=cfg.gemini_api_key)
    return MockEmbeddingProvider()


def build_provider_registry(settings: ProviderSettings | None = None) -> ProviderRegistry:
    cfg = settings or get_provider_settings()
    warnings: list[str] = []

    llm = build_llm_provider(cfg)
    ocr = build_vision_ocr_provider(cfg)
    image = build_image_provider(cfg)
    tts_router = build_tts_router(cfg)
    stt_router = build_stt_router(cfg)
    embeddings = build_embedding_provider(cfg)
    translator = (
        SarvamProvider(api_key=cfg.sarvam_api_key)
        if cfg.akshara_provider_mode == "live" and cfg.sarvam_api_key
        else None
    )

    if cfg.akshara_provider_mode == "live":
        if not cfg.sarvam_api_key:
            warnings.append("SARVAM_API_KEY is not set; OCR/TTS/STT/translate/LLM/SVG will fall back.")
        if isinstance(image, CloudflareImageProvider) and not image.configured:
            warnings.append("Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN to enable comics.")
        if cfg.image_provider == "openai" and not cfg.comic_image_key:
            warnings.append("Set AKSHARA_COMIC_IMAGE_KEY to enable color panel generation.")
        if image.provider_name == "mock-image":
            warnings.append(
                f"IMAGE_PROVIDER={cfg.image_provider} is missing API key; comic panels will use procedural fallback."
            )
        if llm.provider_name == "mock-llm":
            warnings.append(
                f"LLM_PROVIDER={cfg.llm_provider} is missing API key; LLM features will use deterministic fallback."
            )
        if tts_router.global_provider.provider_name.startswith(("mock-", "global-")):
            warnings.append(
                "No live TTS key configured (set SARVAM_API_KEY for bulbul:v4-flash across all languages)."
            )
        if cfg.pgvector_dsn:
            try:
                import psycopg  # type: ignore[import-not-found]  # noqa: F401
            except ImportError:
                warnings.append(
                    "AKSHARA_PGVECTOR_DSN is set but psycopg is not installed (`uv sync --extra pg`). Using SQLite retriever."
                )

    return ProviderRegistry(
        settings=cfg,
        llm=llm,
        ocr=ocr,
        image=image,
        tts_router=tts_router,
        stt_router=stt_router,
        embeddings=embeddings,
        translator=translator,
        warnings=warnings,
    )
