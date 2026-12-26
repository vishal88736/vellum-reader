"""Consolidated re-export of Akshara API settings from `core.config`."""

from core.config import (
    DEFAULT_DEV_ORIGINS,
    DEFAULT_DEV_ORIGIN_REGEX,
    ProviderSettings,
    Settings,
    get_provider_settings,
    get_settings,
)

__all__ = [
    "DEFAULT_DEV_ORIGINS",
    "DEFAULT_DEV_ORIGIN_REGEX",
    "ProviderSettings",
    "Settings",
    "get_provider_settings",
    "get_settings",
]
