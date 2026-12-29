from __future__ import annotations

import json
from pathlib import Path
from typing import Annotated, Literal

from pydantic import AliasChoices, Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

ProviderMode = Literal["mock", "live"]
LLMProviderName = Literal["sarvam", "gemini", "groq", "mock"]
ImageProviderName = Literal["sarvam-svg", "cloudflare", "openai", "flux", "fal", "gemini", "mock"]
IndicTTSProviderName = Literal["sarvam", "mock"]
GlobalTTSProviderName = Literal["bulbul", "cartesia", "elevenlabs", "mock"]
STTProviderName = Literal["sarvam", "groq", "mock"]

_CONFIG_PARENTS = Path(__file__).resolve().parents
_API_DIR = _CONFIG_PARENTS[1] if len(_CONFIG_PARENTS) > 1 else Path.cwd()
_REPO_ROOT = _CONFIG_PARENTS[3] if len(_CONFIG_PARENTS) > 3 else _API_DIR

DEFAULT_DEV_ORIGINS: list[str] = [
    "http://localhost:8081",
    "http://127.0.0.1:8081",
    "http://localhost:19006",
    "http://127.0.0.1:19006",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]

DEFAULT_DEV_ORIGIN_REGEX = (
    r"^https?://("
    r"localhost|"
    r"127\.0\.0\.1|"
    r"10\.\d{1,3}\.\d{1,3}\.\d{1,3}|"
    r"192\.168\.\d{1,3}\.\d{1,3}|"
    r"172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}"
    r")(:\d+)?$"
    r"|^https://([a-zA-Z0-9-]+\.)*expo\.app$"
)


class Settings(BaseSettings):
    """Unified Akshara API + AI provider settings loaded from `.env` and `.env.local`.

    Accepts both unprefixed (`SARVAM_API_KEY`, `BFL_API_KEY`, `FAL_KEY`, ...) and
    `AKSHARA_*`-prefixed environment variables via Pydantic `AliasChoices`.
    """

    model_config = SettingsConfigDict(
        env_file=(
            ".env",
            ".env.local",
            str(_API_DIR / ".env"),
            str(_API_DIR / ".env.local"),
            str(_REPO_ROOT / ".env.local"),
        ),
        env_file_encoding="utf-8",
        extra="ignore",
        populate_by_name=True,
    )

    accounts_table: str | None = Field(default=None, validation_alias="AKSHARA_ACCOUNTS_TABLE")
    google_client_id: str | None = Field(default=None, validation_alias="AKSHARA_GOOGLE_CLIENT_ID")
    artifact_backend: Literal["local", "s3"] = Field(default="local", validation_alias="ARTIFACT_BACKEND")
    s3_access_key_id: str | None = Field(default=None, validation_alias="AWS_ACCESS_KEY_ID", repr=False)
    s3_secret_access_key: str | None = Field(default=None, validation_alias="AWS_SECRET_ACCESS_KEY", repr=False)
    s3_session_token: str | None = Field(default=None, validation_alias="AWS_SESSION_TOKEN", repr=False)
    s3_bucket: str | None = Field(default=None, validation_alias="S3_BUCKET")
    s3_endpoint_url: str | None = Field(default=None, validation_alias="S3_ENDPOINT_URL")
    s3_region: str = Field(default="us-east-1", validation_alias="S3_REGION")
    s3_prefix: str = Field(default="vellum", validation_alias="S3_PREFIX")
    job_backend: Literal["local", "inngest"] = Field(default="local", validation_alias="JOB_BACKEND")
    inngest_event_key: str | None = Field(default=None, validation_alias="INNGEST_EVENT_KEY", repr=False)
    inngest_signing_key: str | None = Field(default=None, validation_alias="INNGEST_SIGNING_KEY", repr=False)
    sentry_dsn: str | None = Field(default=None, validation_alias="SENTRY_DSN", repr=False)

    # Core FastAPI service config
    app_name: str = "Akshara API"
    version: str = "0.1.0"
    env: str = Field(default="development", validation_alias=AliasChoices("AKSHARA_ENV", "ENV"))
    cors_origins: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: list(DEFAULT_DEV_ORIGINS),
        validation_alias=AliasChoices("AKSHARA_CORS_ORIGINS", "CORS_ORIGINS"),
    )

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _parse_cors_origins(cls, value: object) -> list[str]:
        if isinstance(value, list):
            return [str(v).strip() for v in value if str(v).strip()]
        if isinstance(value, str):
            raw = value.strip()
            if not raw:
                return list(DEFAULT_DEV_ORIGINS)
            if raw.startswith("["):
                parsed = json.loads(raw)
                return [str(v).strip() for v in parsed if str(v).strip()]
            return [item.strip() for item in raw.split(",") if item.strip()]
        return list(DEFAULT_DEV_ORIGINS)
    cors_origin_regex: str | None = Field(
        default=DEFAULT_DEV_ORIGIN_REGEX,
        validation_alias=AliasChoices("AKSHARA_CORS_ORIGIN_REGEX", "CORS_ORIGIN_REGEX"),
    )
    storage_dir: Path = Field(
        default_factory=lambda: Path("data"),
        validation_alias=AliasChoices("AKSHARA_STORAGE_DIR", "STORAGE_DIR"),
    )
    web_dist_dir: Path | None = Field(
        default=None,
        validation_alias=AliasChoices("AKSHARA_WEB_DIST_DIR", "WEB_DIST_DIR"),
    )
    max_upload_mb: int = Field(
        default=50,
        ge=1,
        le=200,
        validation_alias=AliasChoices("AKSHARA_MAX_UPLOAD_MB", "MAX_UPLOAD_MB"),
    )
    allow_private_urls: bool = Field(
        default=False,
        validation_alias=AliasChoices("AKSHARA_ALLOW_PRIVATE_URLS", "ALLOW_PRIVATE_URLS"),
    )
    pgvector_dsn: str | None = Field(
        default=None,
        validation_alias=AliasChoices("AKSHARA_PGVECTOR_DSN", "PGVECTOR_DSN"),
    )

    # Provider routing switches (defaults to 100% Sarvam AI — only SARVAM_API_KEY needed in live mode)
    akshara_provider_mode: ProviderMode = Field(
        default="mock",
        validation_alias=AliasChoices("AKSHARA_PROVIDER_MODE", "PROVIDER_MODE"),
    )
    llm_provider: LLMProviderName = Field(
        default="sarvam",
        validation_alias=AliasChoices("LLM_PROVIDER", "AKSHARA_LLM_PROVIDER"),
    )
    image_provider: ImageProviderName = Field(
        default="sarvam-svg",
        validation_alias=AliasChoices("IMAGE_PROVIDER", "AKSHARA_IMAGE_PROVIDER"),
    )
    sarvam_comic_svg_model: str = Field(
        default="deepseekv4.1-flash-1017",
        validation_alias=AliasChoices("SARVAM_COMIC_SVG_MODEL", "AKSHARA_SARVAM_COMIC_SVG_MODEL"),
    )
    tts_indic_provider: IndicTTSProviderName = Field(
        default="sarvam",
        validation_alias=AliasChoices("TTS_INDIC_PROVIDER", "AKSHARA_TTS_INDIC_PROVIDER"),
    )
    tts_global_provider: GlobalTTSProviderName = Field(
        default="bulbul",
        validation_alias=AliasChoices("TTS_GLOBAL_PROVIDER", "AKSHARA_TTS_GLOBAL_PROVIDER"),
    )
    stt_provider: STTProviderName = Field(
        default="sarvam",
        validation_alias=AliasChoices("STT_PROVIDER", "AKSHARA_STT_PROVIDER"),
    )

    # Optional provider credentials (unprefixed or AKSHARA_*-prefixed)
    sarvam_api_key: str | None = Field(
        default=None,
        validation_alias=AliasChoices("SARVAM_API_KEY", "AKSHARA_SARVAM_API_KEY"),
    )
    cloudflare_account_id: str = Field(default="", validation_alias="CLOUDFLARE_ACCOUNT_ID")
    cloudflare_api_token: str = Field(default="", validation_alias="CLOUDFLARE_API_TOKEN", repr=False, exclude=True)
    comic_image_key: str | None = Field(default=None, validation_alias="AKSHARA_COMIC_IMAGE_KEY", repr=False)
    gemini_api_key: str | None = Field(
        default=None,
        validation_alias=AliasChoices("GEMINI_API_KEY", "AKSHARA_GEMINI_API_KEY"),
    )
    groq_api_key: str | None = Field(
        default=None,
        validation_alias=AliasChoices("GROQ_API_KEY", "AKSHARA_GROQ_API_KEY"),
    )
    bfl_api_key: str | None = Field(
        default=None,
        validation_alias=AliasChoices(
            "BFL_API_KEY",
            "FLUX_API_KEY",
            "AKSHARA_BFL_API_KEY",
            "AKSHARA_FLUX_API_KEY",
        ),
    )
    fal_key: str | None = Field(
        default=None,
        validation_alias=AliasChoices("FAL_KEY", "AKSHARA_FAL_KEY"),
    )
    cartesia_api_key: str | None = Field(
        default=None,
        validation_alias=AliasChoices("CARTESIA_API_KEY", "AKSHARA_CARTESIA_API_KEY"),
    )
    elevenlabs_api_key: str | None = Field(
        default=None,
        validation_alias=AliasChoices("ELEVENLABS_API_KEY", "AKSHARA_ELEVENLABS_API_KEY"),
    )

    @property
    def flux_api_key(self) -> str | None:
        """Backwards-compatible alias for `bfl_api_key`."""
        return self.bfl_api_key


# Backwards-compatible alias so existing imports keep working unchanged.
ProviderSettings = Settings


def get_settings() -> Settings:
    return Settings()


def get_provider_settings() -> Settings:
    return Settings()
