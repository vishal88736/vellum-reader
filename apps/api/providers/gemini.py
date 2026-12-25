from __future__ import annotations

import base64
import json
import re
from typing import AsyncIterator, TypeVar

import httpx
from pydantic import BaseModel

from providers.base import OCRPageBlock, enforce_no_text_constraint

SchemaT = TypeVar("SchemaT", bound=BaseModel)

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta"


class GeminiProvider:
    """Google Gemini adapter covering structured JSON LLM, Vision OCR, Image, and Embeddings."""

    provider_name = "gemini"

    def __init__(
        self,
        api_key: str,
        *,
        llm_model: str = "gemini-2.5-flash",
        embedding_model: str = "text-embedding-004",
    ) -> None:
        self._api_key = api_key
        self._llm_model = llm_model
        self._embedding_model = embedding_model

    async def generate_json(
        self,
        prompt: str,
        schema: type[SchemaT],
        system_prompt: str = "",
    ) -> SchemaT:
        url = f"{GEMINI_API_BASE}/models/{self._llm_model}:generateContent"
        body: dict[str, object] = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {
                "responseMimeType": "application/json",
                "responseSchema": schema.model_json_schema(),
            },
        }
        if system_prompt:
            body["systemInstruction"] = {"parts": [{"text": system_prompt}]}

        async with httpx.AsyncClient(timeout=45.0) as client:
            resp = await client.post(url, params={"key": self._api_key}, json=body)
            resp.raise_for_status()
            data = resp.json()
        raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
        match = re.search(r"\{[\s\S]*\}", raw_text)
        return schema.model_validate_json(match.group(0) if match else raw_text)

    async def stream_text(self, prompt: str, context: str = "") -> AsyncIterator[str]:
        url = f"{GEMINI_API_BASE}/models/{self._llm_model}:generateContent"
        combined = f"Context:\n{context}\n\nQuestion:\n{prompt}" if context else prompt
        async with httpx.AsyncClient(timeout=45.0) as client:
            resp = await client.post(
                url,
                params={"key": self._api_key},
                json={"contents": [{"role": "user", "parts": [{"text": combined}]}]},
            )
            resp.raise_for_status()
            data = resp.json()
        text = data["candidates"][0]["content"]["parts"][0]["text"]
        for word in text.split(" "):
            yield word + " "

    async def extract_page_blocks(
        self,
        image_bytes: bytes,
        hint_language: str | None = None,
    ) -> list[OCRPageBlock]:
        url = f"{GEMINI_API_BASE}/models/{self._llm_model}:generateContent"
        b64 = base64.b64encode(image_bytes).decode("ascii")
        prompt = (
            "Extract ordered layout blocks from this scanned page as JSON array of "
            "{type, text, bbox: [x0,y0,x1,y1] normalized 0..1, confidence}. "
            f"Language hint: {hint_language or 'auto'}."
        )
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                url,
                params={"key": self._api_key},
                json={
                    "contents": [
                        {
                            "role": "user",
                            "parts": [
                                {"text": prompt},
                                {"inlineData": {"mimeType": "image/png", "data": b64}},
                            ],
                        }
                    ],
                    "generationConfig": {"responseMimeType": "application/json"},
                },
            )
            resp.raise_for_status()
            raw = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
        items = json.loads(raw)
        return [OCRPageBlock.model_validate(item) for item in items]

    async def generate_panel(
        self,
        scene_prompt: str,
        style_preset: str,
        continuity_seed: str,
        aspect_ratio: str = "4:3",
    ) -> bytes:
        constrained = enforce_no_text_constraint(
            f"[{style_preset} | seed={continuity_seed} | {aspect_ratio}] {scene_prompt}"
        )
        url = f"{GEMINI_API_BASE}/models/imagen-3.0-generate-002:predict"
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                url,
                params={"key": self._api_key},
                json={
                    "instances": [{"prompt": constrained}],
                    "parameters": {"sampleCount": 1, "aspectRatio": aspect_ratio},
                },
            )
            resp.raise_for_status()
            b64 = resp.json()["predictions"][0]["bytesBase64Encoded"]
        return base64.b64decode(b64)

    async def embed_texts(self, texts: list[str]) -> list[list[float]]:
        url = f"{GEMINI_API_BASE}/models/{self._embedding_model}:batchEmbedContents"
        requests = [
            {"model": f"models/{self._embedding_model}", "content": {"parts": [{"text": t}]}}
            for t in texts
        ]
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(url, params={"key": self._api_key}, json={"requests": requests})
            resp.raise_for_status()
            embeddings = resp.json()["embeddings"]
        return [list(item["values"]) for item in embeddings]
