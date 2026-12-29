"""Workers AI FLUX.1 Schnell. Only the illustration brief leaves the server."""

import base64
import re

import httpx

from providers.base import art_direction

MODEL = "@cf/black-forest-labs/flux-1-schnell"


class CloudflarePanelError(RuntimeError):
    """Safe for display in a comic job response."""


class CloudflareImageProvider:
    provider_name = "cloudflare"

    def __init__(self, account_id: str, token: str, *, transport: httpx.AsyncBaseTransport | None = None):
        self._account = account_id.strip()
        self._token = token.strip()
        self._transport = transport

    @property
    def configured(self) -> bool:
        return bool(re.fullmatch(r"[a-fA-F0-9]{32}", self._account) and self._token)

    async def generate_panel(
        self, scene_prompt: str, style_preset: str, continuity_seed: str, aspect_ratio: str = "4:3"
    ) -> bytes:
        if not self.configured:
            raise CloudflarePanelError("Cloudflare comic illustration is not configured.")
        # This endpoint produces square images and rejects a seed field. Use the
        # recurring cast descriptions in the scene brief to keep designs consistent.
        brief = " ".join(scene_prompt.split())
        style = art_direction(style_preset).replace("comic panel", "wordless storybook illustration").replace(
            "No text or speech bubbles.", "Full bleed painting, uninterrupted scenery."
        )
        prompt = f"{style} {brief[:2048 - len(style) - 1]}"
        url = f"https://api.cloudflare.com/client/v4/accounts/{self._account}/ai/run/{MODEL}"
        async with httpx.AsyncClient(timeout=120, transport=self._transport) as client:
            response = await client.post(
                url, headers={"Authorization": f"Bearer {self._token}"},
                json={"prompt": prompt, "steps": 4},
            )
        if response.status_code in (401, 403):
            raise CloudflarePanelError("Cloudflare denied access. Check Workers AI permissions.")
        if response.status_code in (402, 429):
            raise CloudflarePanelError("Cloudflare illustration limit reached. Please try later.")
        if not response.is_success:
            raise CloudflarePanelError(f"Cloudflare illustration failed (HTTP {response.status_code}).")
        try:
            payload = response.json()
            if not payload.get("success"):
                raise ValueError("Unsuccessful result")
            data = base64.b64decode(payload["result"]["image"], validate=True)
            if not data.startswith((b"\xff\xd8\xff", b"\x89PNG\r\n\x1a\n")):
                raise ValueError("Missing image")
            return data
        except (ValueError, KeyError, TypeError, AttributeError) as exc:
            raise CloudflarePanelError("Cloudflare returned an invalid illustration. Please retry.") from exc
