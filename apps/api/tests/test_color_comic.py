import asyncio
import base64
import io
import json

import httpx
import pytest
from PIL import Image

from core.config import Settings
from providers.color_comic import ColorComicProvider
from providers.router import build_image_provider


@pytest.mark.parametrize("ratio,size", [("4:3", "1536x1024"), ("3:4", "1024x1536")])
def test_color_panel_request(ratio, size):
    png = io.BytesIO()
    Image.new("RGB", (32, 24), "orange").save(png, "PNG")

    def handle(request):
        assert request.headers["authorization"] == "Bearer local-fixture"
        assert request.url.path == "/v1/images/generations"
        payload = json.loads(request.content)
        assert payload["size"] == size
        assert "full-color" in payload["prompt"]
        assert "silver hair" in payload["prompt"]
        assert "river" in payload["prompt"]
        assert "no speech bubbles" in payload["prompt"]
        assert "local-fixture" not in payload["prompt"]
        return httpx.Response(200, json={"data": [{"b64_json": base64.b64encode(png.getvalue()).decode()}]})

    provider = ColorComicProvider("local-fixture", transport=httpx.MockTransport(handle))
    assert asyncio.run(provider.generate_panel("river", "editorial_ink", "silver hair", ratio)) == png.getvalue()


def test_color_provider_requires_explicit_key():
    cfg = Settings(_env_file=None, AKSHARA_PROVIDER_MODE="live", IMAGE_PROVIDER="openai",
                   AKSHARA_COMIC_IMAGE_KEY="", SARVAM_API_KEY="fixture")
    image = build_image_provider(cfg)
    assert image.provider_name == "openai"
    with pytest.raises(RuntimeError, match="key"):
        asyncio.run(image.generate_panel("a bird", "webtoon", "dawn"))
