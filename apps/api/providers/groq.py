from __future__ import annotations

import re
from typing import AsyncIterator, TypeVar

import httpx
from pydantic import BaseModel

SchemaT = TypeVar("SchemaT", bound=BaseModel)

GROQ_API_BASE = "https://api.groq.com/openai/v1"


class GroqProvider:
    """Fast Groq adapter for Ask-Akshu LLM Q&A and Whisper STT."""

    provider_name = "groq"

    def __init__(
        self,
        api_key: str,
        *,
        llm_model: str = "llama-3.3-70b-versatile",
        stt_model: str = "whisper-large-v3-turbo",
    ) -> None:
        self._api_key = api_key
        self._llm_model = llm_model
        self._stt_model = stt_model

    async def generate_json(
        self,
        prompt: str,
        schema: type[SchemaT],
        system_prompt: str = "",
    ) -> SchemaT:
        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        messages.append({"role": "user", "content": prompt})

        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                f"{GROQ_API_BASE}/chat/completions",
                headers={"Authorization": f"Bearer {self._api_key}"},
                json={
                    "model": self._llm_model,
                    "messages": messages,
                    "response_format": {"type": "json_object"},
                },
            )
            resp.raise_for_status()
            raw = resp.json()["choices"][0]["message"]["content"]
        match = re.search(r"\{[\s\S]*\}", raw)
        return schema.model_validate_json(match.group(0) if match else raw)

    async def stream_text(self, prompt: str, context: str = "") -> AsyncIterator[str]:
        user_msg = f"Context:\n{context}\n\nQuestion:\n{prompt}" if context else prompt
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                f"{GROQ_API_BASE}/chat/completions",
                headers={"Authorization": f"Bearer {self._api_key}"},
                json={
                    "model": self._llm_model,
                    "messages": [
                        {
                            "role": "system",
                            "content": "You are Akshu. Answer strictly from the provided document context.",
                        },
                        {"role": "user", "content": user_msg},
                    ],
                },
            )
            resp.raise_for_status()
            text = resp.json()["choices"][0]["message"]["content"]
        for word in text.split(" "):
            yield word + " "

    async def transcribe(
        self,
        audio_bytes: bytes,
        language_hint: str | None = None,
    ) -> str:
        data: dict[str, str] = {"model": self._stt_model}
        if language_hint:
            data["language"] = language_hint.split("-")[0].lower()
        async with httpx.AsyncClient(timeout=45.0) as client:
            resp = await client.post(
                f"{GROQ_API_BASE}/audio/transcriptions",
                headers={"Authorization": f"Bearer {self._api_key}"},
                data=data,
                files={"file": ("clip.wav", audio_bytes, "audio/wav")},
            )
            resp.raise_for_status()
            return str(resp.json().get("text", "")).strip()
