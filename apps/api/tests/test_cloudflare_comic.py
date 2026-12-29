import asyncio
import base64
import io
import json

import httpx
import pytest
from PIL import Image

from core.config import Settings
from providers.cloudflare import MODEL, CloudflareImageProvider, CloudflarePanelError
from providers.router import build_provider_registry


def test_cloudflare_brief_and_image():
    data = io.BytesIO()
    Image.new("RGB", (32, 32), "orange").save(data, "JPEG")

    def handle(request):
        assert request.url.path == "/client/v4/accounts/" + "a"*32 + "/ai/run/" + MODEL
        assert request.headers["authorization"] == "Bearer fixture"
        payload = json.loads(request.content)
        assert set(payload) == {"prompt", "steps"}
        assert payload["steps"] == 4
        assert "sage" in payload["prompt"] and "full-color" in payload["prompt"]
        assert len(payload["prompt"]) <= 2048
        assert "fixture" not in payload["prompt"]
        return httpx.Response(200, json={"success": True, "result": {
            "image": base64.b64encode(data.getvalue()).decode()
        }})

    provider = CloudflareImageProvider("a"*32, "fixture", transport=httpx.MockTransport(handle))
    assert asyncio.run(provider.generate_panel("sage " * 550, "editorial_ink", "test")) == data.getvalue()


@pytest.mark.parametrize("status,match", [(403, "denied"), (429, "limit"), (200, "invalid"), (503, "503")])
def test_cloudflare_rejects_error_responses(status, match):
    transport = httpx.MockTransport(lambda _: httpx.Response(status, json={"success": False}))
    provider = CloudflareImageProvider("a"*32, "fixture", transport=transport)
    with pytest.raises(CloudflarePanelError, match=match):
        asyncio.run(provider.generate_panel("river", "webtoon", "episode"))


def test_no_silent_svg_substitution():
    cfg = Settings(_env_file=None, AKSHARA_PROVIDER_MODE="live", IMAGE_PROVIDER="cloudflare",
                   CLOUDFLARE_ACCOUNT_ID="a"*32, CLOUDFLARE_API_TOKEN="", SARVAM_API_KEY="fixture")
    registry = build_provider_registry(cfg)
    assert registry.image.provider_name == "cloudflare"
    assert registry.llm.provider_name == "sarvam"
    assert any("CLOUDFLARE" in warning for warning in registry.warnings)
    with pytest.raises(CloudflarePanelError, match="configured"):
        asyncio.run(registry.image.generate_panel("river", "editorial_ink", "episode"))
