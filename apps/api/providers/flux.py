from __future__ import annotations

import httpx

from providers.base import enforce_no_text_constraint

FLUX_API_BASE = "https://api.bfl.ai/v1"
NEGATIVE_CONSTRAINT = "strictly no text, no speech bubbles, no watermarks"


class FluxImageProvider:
    """Flux comic panel generator enforcing text-free, speech-bubble-free, watermark-free output."""

    provider_name = "flux"

    def __init__(self, api_key: str, *, endpoint: str = f"{FLUX_API_BASE}/flux-pro-1.1") -> None:
        self._api_key = api_key
        self._endpoint = endpoint

    def build_constrained_prompt(self, scene_prompt: str, style_preset: str) -> str:
        styled = f"Style preset: {style_preset}. {scene_prompt}"
        return enforce_no_text_constraint(styled)

    async def generate_panel(
        self,
        scene_prompt: str,
        style_preset: str,
        continuity_seed: str,
        aspect_ratio: str = "4:3",
    ) -> bytes:
        prompt = self.build_constrained_prompt(scene_prompt, style_preset)
        width, height = (1024, 768) if aspect_ratio == "4:3" else (768, 1024)
        async with httpx.AsyncClient(timeout=60.0) as client:
            start = await client.post(
                self._endpoint,
                headers={"x-key": self._api_key},
                json={
                    "prompt": prompt,
                    "width": width,
                    "height": height,
                    "seed": abs(hash(continuity_seed)) % (2**31),
                    "output_format": "webp",
                },
            )
            start.raise_for_status()
            payload = start.json()
            if "sample" in payload:
                img_resp = await client.get(payload["sample"])
                img_resp.raise_for_status()
                return img_resp.content
            raise RuntimeError("Flux did not return a sample image URL.")
