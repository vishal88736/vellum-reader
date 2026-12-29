from __future__ import annotations

import asyncio
import hashlib

import httpx

from providers.base import art_direction, enforce_no_text_constraint

FLUX_API_BASE = "https://api.bfl.ai/v1"
FAL_API_BASE = "https://fal.run/fal-ai/flux/dev"
NEGATIVE_CONSTRAINT = "strictly no text, no speech bubbles, no watermarks"
EDITORIAL_GUARDRAIL = (
    "no text, no speech bubbles, no letters, no watermarks, "
    "one full-bleed illustration, no frames or split screens"
)


def deterministic_seed(continuity_seed: str) -> int:
    """Stable cross-process 32-bit seed derived via SHA-256 (never Python `hash()`)."""
    return int(hashlib.sha256(continuity_seed.encode("utf-8")).hexdigest()[:8], 16)


def _apply_editorial_guardrail(scene_prompt: str, style_preset: str) -> str:
    styled = f"Style preset: {style_preset}. {art_direction(style_preset)} {scene_prompt.rstrip('. ')}. {EDITORIAL_GUARDRAIL}"
    return enforce_no_text_constraint(styled)


class FluxImageProvider:
    """BFL Flux comic panel generator with deterministic SHA-256 seeds & async polling."""

    provider_name = "flux"

    def __init__(
        self,
        api_key: str,
        *,
        endpoint: str = f"{FLUX_API_BASE}/flux-pro-1.1",
        poll_interval_seconds: float = 0.5,
        max_wait_seconds: float = 60.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._api_key = api_key
        self._endpoint = endpoint
        self._poll_interval = poll_interval_seconds
        self._max_wait = max_wait_seconds
        self._transport = transport

    def build_constrained_prompt(self, scene_prompt: str, style_preset: str) -> str:
        return _apply_editorial_guardrail(scene_prompt, style_preset)

    async def generate_panel(
        self,
        scene_prompt: str,
        style_preset: str,
        continuity_seed: str,
        aspect_ratio: str = "4:3",
    ) -> bytes:
        prompt = self.build_constrained_prompt(scene_prompt, style_preset)
        width, height = (1024, 768) if aspect_ratio == "4:3" else (768, 1024)
        seed = deterministic_seed(continuity_seed)

        async with httpx.AsyncClient(timeout=60.0, transport=self._transport) as client:
            start = await client.post(
                self._endpoint,
                headers={"x-key": self._api_key},
                json={
                    "prompt": prompt,
                    "width": width,
                    "height": height,
                    "seed": seed,
                    "output_format": "webp",
                },
            )
            start.raise_for_status()
            payload = start.json()

            # Direct synchronous response (some gateways return `sample` immediately).
            if isinstance(payload.get("sample"), str) and payload["sample"]:
                img_resp = await client.get(payload["sample"])
                img_resp.raise_for_status()
                return img_resp.content

            polling_url = payload.get("polling_url")
            if not polling_url and payload.get("id"):
                polling_url = f"{FLUX_API_BASE}/get_result?id={payload['id']}"
            if not polling_url:
                raise RuntimeError("Flux did not return a sample URL or polling_url.")

            loop = asyncio.get_running_loop()
            deadline = loop.time() + self._max_wait
            delay = self._poll_interval

            while loop.time() < deadline:
                await asyncio.sleep(delay)
                poll_resp = await client.get(str(polling_url), headers={"x-key": self._api_key})
                poll_resp.raise_for_status()
                poll_data = poll_resp.json()
                status = str(poll_data.get("status", "")).lower()

                if status in {"ready", "completed", "succeeded"}:
                    result = poll_data.get("result") or {}
                    sample_url = result.get("sample") or poll_data.get("sample")
                    if not sample_url:
                        raise RuntimeError("Flux job reported Ready without a sample URL.")
                    img_resp = await client.get(str(sample_url))
                    img_resp.raise_for_status()
                    return img_resp.content

                if status in {"error", "failed", "request moderated", "content moderated"}:
                    raise RuntimeError(f"Flux image job failed with status={poll_data.get('status')}")

                delay = min(4.0, delay * 1.5)

            raise TimeoutError(f"Flux image job timed out after {self._max_wait:.1f}s.")


class FalImageProvider:
    """Secondary fal.ai Flux comic panel adapter enforcing identical editorial guardrails."""

    provider_name = "fal"

    def __init__(
        self,
        api_key: str,
        *,
        endpoint: str = FAL_API_BASE,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._api_key = api_key
        self._endpoint = endpoint
        self._transport = transport

    def build_constrained_prompt(self, scene_prompt: str, style_preset: str) -> str:
        return _apply_editorial_guardrail(scene_prompt, style_preset)

    async def generate_panel(
        self,
        scene_prompt: str,
        style_preset: str,
        continuity_seed: str,
        aspect_ratio: str = "4:3",
    ) -> bytes:
        prompt = self.build_constrained_prompt(scene_prompt, style_preset)
        image_size = "landscape_4_3" if aspect_ratio == "4:3" else "portrait_4_3"
        seed = deterministic_seed(continuity_seed)

        async with httpx.AsyncClient(timeout=60.0, transport=self._transport) as client:
            resp = await client.post(
                self._endpoint,
                headers={"Authorization": f"Key {self._api_key}", "Content-Type": "application/json"},
                json={
                    "prompt": prompt,
                    "image_size": image_size,
                    "seed": seed,
                    "output_format": "webp",
                },
            )
            resp.raise_for_status()
            payload = resp.json()
            images = payload.get("images") or []
            if not images or not images[0].get("url"):
                raise RuntimeError("fal.ai did not return an image URL.")
            img_resp = await client.get(str(images[0]["url"]))
            img_resp.raise_for_status()
            return img_resp.content
