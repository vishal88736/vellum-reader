from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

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
)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="AKSHARA_",
        env_file=".env",
        extra="ignore",
    )

    app_name: str = "Akshara API"
    version: str = "0.1.0"
    env: str = "development"
    cors_origins: list[str] = Field(default_factory=lambda: list(DEFAULT_DEV_ORIGINS))
    cors_origin_regex: str | None = DEFAULT_DEV_ORIGIN_REGEX


def get_settings() -> Settings:
    return Settings()
