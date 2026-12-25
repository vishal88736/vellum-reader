from __future__ import annotations

from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

ProviderMode = Literal["mock", "live"]
LLMProviderName = Literal["gemini", "groq", "mock"]
ImageProviderName = Literal["flux", "gemini", "mock"]
IndicTTSProviderName = Literal["sarvam", "mock"]
GlobalTTSProviderName = Literal["cartesia", "elevenlabs", "mock"]
STTProviderName = Literal["sarvam", "groq", "mock"]


class ProviderSettings(BaseSettings):
    """Environment-driven provider configuration loaded from `.env`."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        populate_by_name=True,
    )

    akshara_provider_mode: ProviderMode = Field(default="mock", alias="AKSHARA_PROVIDER_MODE")
    llm_provider: LLMProviderName = Field(default="mock", alias="LLM_PROVIDER")
    image_provider: ImageProviderName = Field(default="mock", alias="IMAGE_PROVIDER")
    tts_indic_provider: IndicTTSProviderName = Field(default="mock", alias="TTS_INDIC_PROVIDER")
    tts_global_provider: GlobalTTSProviderName = Field(default="mock", alias="TTS_GLOBAL_PROVIDER")
    stt_provider: STTProviderName = Field(default="mock", alias="STT_PROVIDER")

    # Optional provider API credentials
    gemini_api_key: str | None = Field(default=None, alias="GEMINI_API_KEY")
    groq_api_key: str | None = Field(default=None, alias="GROQ_API_KEY")
    sarvam_api_key: str | None = Field(default=None, alias="SARVAM_API_KEY")
    flux_api_key: str | None = Field(default=None, alias="FLUX_API_KEY")
    cartesia_api_key: str | None = Field(default=None, alias="CARTESIA_API_KEY")
    elevenlabs_api_key: str | None = Field(default=None, alias="ELEVENLABS_API_KEY")


def get_provider_settings() -> ProviderSettings:
    return ProviderSettings()
