from __future__ import annotations

import asyncio
import base64
import io
import re
import wave
from typing import AsyncIterator, TypeVar

import httpx
from pydantic import BaseModel

from providers.base import AlignmentSpan, OCRPageBlock

SchemaT = TypeVar("SchemaT", bound=BaseModel)

SARVAM_API_BASE = "https://api.sarvam.ai"

TRANSLATE_BCP47: dict[str, str] = {
    "as": "as-IN",
    "bn": "bn-IN",
    "brx": "brx-IN",
    "doi": "doi-IN",
    "en": "en-IN",
    "gu": "gu-IN",
    "hi": "hi-IN",
    "kn": "kn-IN",
    "kok": "kok-IN",
    "ks": "ks-IN",
    "mai": "mai-IN",
    "ml": "ml-IN",
    "mni": "mni-IN",
    "mr": "mr-IN",
    "ne": "ne-IN",
    "od": "od-IN",
    "or": "od-IN",
    "pa": "pa-IN",
    "sa": "sa-IN",
    "sat": "sat-IN",
    "sd": "sd-IN",
    "ta": "ta-IN",
    "te": "te-IN",
    "ur": "ur-IN",
    "hi-en": "hi-IN",
    "en-hi": "hi-IN",
    "enhi": "hi-IN",
}

# Live-verified Bulbul v4 Flash locales (ur-IN requires bulbul:v3; as-IN requires beta access).
TTS_BCP47: dict[str, str] = {
    "bn": "bn-IN",
    "en": "en-IN",
    "gu": "gu-IN",
    "hi": "hi-IN",
    "kn": "kn-IN",
    "ml": "ml-IN",
    "mr": "mr-IN",
    "od": "od-IN",
    "or": "od-IN",
    "pa": "pa-IN",
    "sa": "hi-IN",  # Devanagari pronunciation fallback (no dedicated sa-IN TTS locale)
    "ta": "ta-IN",
    "te": "te-IN",
    "hi-en": "hi-IN",
    "en-hi": "hi-IN",
    "enhi": "hi-IN",
}

STT_BCP47: dict[str, str] = {
    **TRANSLATE_BCP47,
    "sa": "hi-IN",
}

BCP47_LOCALE: dict[str, str] = dict(TRANSLATE_BCP47)


def resolve_bcp47(
    language: str | None,
    table: dict[str, str],
    *,
    endpoint: str,
    default: str | None = None,
) -> str:
    """Resolve an ISO or BCP-47 language code explicitly; never silently fall back to Hindi."""
    if not language or not language.strip():
        if default is not None:
            return default
        raise ValueError(f"Language code is required for {endpoint}.")
    norm = language.strip().lower().replace("_", "-")
    if norm in table:
        return table[norm]
    if "-" in norm:
        base, region = norm.split("-", 1)
        if region == "in" and base in table:
            return table[base]
    supported = ", ".join(sorted({k for k in table if "-" not in k and k not in {"od", "enhi"}}))
    raise ValueError(f"Unsupported language '{language}' for {endpoint}. Supported: {supported}.")


def _split_translation_chunks(text: str, limit: int = 1800) -> list[str]:
    cleaned = text.strip()
    if len(cleaned) <= limit:
        return [cleaned] if cleaned else []
    chunks: list[str] = []
    start = 0
    while start < len(cleaned):
        if len(cleaned) - start <= limit:
            tail = cleaned[start:].strip()
            if tail:
                chunks.append(tail)
            break
        end = cleaned.rfind(" ", start, start + limit + 1)
        if end <= start:
            end = start + limit
        chunk = cleaned[start:end].strip()
        if chunk:
            chunks.append(chunk)
        start = end + (1 if end < len(cleaned) and cleaned[end] == " " else 0)
    return chunks

DEFAULT_BULBUL_V4_SPEAKERS: dict[str, str] = {
    "hi-IN": "aparna_hi_customer",
    "en-IN": "simran_en_customer",
    "bn-IN": "roopa_bn_conversational",
    "ta-IN": "gokul_ta_narration",
    "te-IN": "kavitha_te_conversation",
    "mr-IN": "ishita_mr_conversational",
    "gu-IN": "bhavik_gu_conversation",
    "kn-IN": "chaitra_kn_conversation",
    "pa-IN": "anand_pa_conversation",
    "enhi": "shubh_enhi_ads",
}


class SarvamProvider:
    """Unified Sarvam AI adapter across Bulbul v4 Flash TTS, Saaras v4 STT,
    Sarvam Vision OCR, Sarvam Translate, Sarvam-105B / Conversations LLM,
    Sarvam Prism Decisions API, and EmbeddingGemma 2.
    """

    provider_name = "sarvam"

    def __init__(
        self,
        api_key: str,
        *,
        base_url: str = SARVAM_API_BASE,
        poll_interval_seconds: float = 2.0,
        max_wait_seconds: float = 300.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._api_key = api_key
        self._base_url = base_url.rstrip("/")
        self._poll_interval = poll_interval_seconds
        self._max_wait = max_wait_seconds
        self._transport = transport

    def _headers(self) -> dict[str, str]:
        return {"api-subscription-key": self._api_key}

    def _to_bcp47(self, language: str | None, *, default: str = "en-IN") -> str:
        return resolve_bcp47(language, STT_BCP47, endpoint="Sarvam API", default=default)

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

        async with httpx.AsyncClient(timeout=45.0, transport=self._transport) as client:
            resp = await client.post(
                f"{self._base_url}/v1/chat/completions",
                headers={**self._headers(), "Content-Type": "application/json"},
                json={
                    "model": "sarvam-105b",
                    "max_tokens": 8192,
                    "reasoning_effort": None,
                    "messages": messages,
                },
            )
            resp.raise_for_status()
            choice = resp.json()["choices"][0]
            finish_reason = choice.get("finish_reason")
            raw = choice["message"].get("content") or ""
        if not str(raw).strip():
            raise ValueError(
                f"Sarvam-105B returned blank/whitespace content (finish_reason={finish_reason})."
            )
        match = re.search(r"\{[\s\S]*\}", raw)
        if not match:
            raise ValueError(
                f"Sarvam-105B response did not contain JSON (finish_reason={finish_reason})."
            )
        return schema.model_validate_json(match.group(0))

    async def generate_conversation_json(
        self,
        prompt: str,
        schema: type[SchemaT],
        system_prompt: str = "",
    ) -> SchemaT:
        """Low-latency conversational JSON via `sarvam-105b-conversations` (reasoning off)."""
        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        messages.append({"role": "user", "content": prompt})

        async with httpx.AsyncClient(timeout=30.0, transport=self._transport) as client:
            resp = await client.post(
                f"{self._base_url}/v1/chat/completions",
                headers={**self._headers(), "Content-Type": "application/json"},
                json={
                    "model": "sarvam-105b-conversations",
                    "reasoning_effort": None,
                    "messages": messages,
                },
            )
            resp.raise_for_status()
            raw = resp.json()["choices"][0]["message"].get("content") or ""
        match = re.search(r"\{[\s\S]*\}", raw)
        if not match:
            raise ValueError("sarvam-105b-conversations response did not contain JSON.")
        return schema.model_validate_json(match.group(0))

    async def classify_key_insight(
        self,
        text: str,
        *,
        threshold: float = 0.5,
    ) -> tuple[bool, float]:
        """Score whether a passage is a key insight or twist via `sarvam-prism` (`/v2/systemone`)."""
        async with httpx.AsyncClient(timeout=15.0, transport=self._transport) as client:
            resp = await client.post(
                f"{self._base_url}/v2/systemone",
                headers={**self._headers(), "Content-Type": "application/json"},
                json={
                    "model": "sarvam-prism",
                    "state": text[:4000],
                    "questions": {
                        "is_key_insight": {
                            "type": "noul",
                            "instructions": (
                                "Does this passage contain a surprising twist, breakthrough formula, "
                                "core thesis, or pivotal takeaway worth highlighting as a key insight?"
                            ),
                        }
                    },
                },
            )
            resp.raise_for_status()
            prob = float(resp.json()["answers"]["is_key_insight"]["noul"])
        return (prob >= threshold, prob)

    async def stream_text(self, prompt: str, context: str = "") -> AsyncIterator[str]:
        user_msg = f"Context:\n{context}\n\nQuestion:\n{prompt}" if context else prompt
        async with httpx.AsyncClient(timeout=35.0, transport=self._transport) as client:
            resp = await client.post(
                f"{self._base_url}/v1/chat/completions",
                headers={**self._headers(), "Content-Type": "application/json"},
                json={
                    "model": "sarvam-105b",
                    "reasoning_effort": None,
                    "messages": [
                        {
                            "role": "system",
                            "content": "You are Akshu, a strictly document-grounded reading companion.",
                        },
                        {"role": "user", "content": user_msg},
                    ],
                },
            )
            resp.raise_for_status()
            text = resp.json()["choices"][0]["message"].get("content") or ""
        for word in text.split(" "):
            yield word + " "

    async def translate_text(
        self,
        text: str,
        source_language: str,
        target_language: str,
    ) -> str:
        src_bcp47 = resolve_bcp47(source_language, TRANSLATE_BCP47, endpoint="Sarvam Translate")
        tgt_bcp47 = resolve_bcp47(target_language, TRANSLATE_BCP47, endpoint="Sarvam Translate")
        cleaned = text.strip()
        if not cleaned or src_bcp47 == tgt_bcp47:
            return cleaned
        chunks = _split_translation_chunks(cleaned, 1800)
        pieces: list[str] = []
        async with httpx.AsyncClient(timeout=20.0, transport=self._transport) as client:
            for chunk in chunks:
                resp = await client.post(
                    f"{self._base_url}/translate",
                    headers={**self._headers(), "Content-Type": "application/json"},
                    json={
                        "input": chunk,
                        "source_language_code": src_bcp47,
                        "target_language_code": tgt_bcp47,
                        "model": "sarvam-translate:v1",
                    },
                )
                resp.raise_for_status()
                piece = resp.json().get("translated_text")
                if not isinstance(piece, str) or not piece.strip():
                    raise RuntimeError("Translation provider returned an empty segment")
                pieces.append(piece.strip())
        return " ".join(p for p in pieces if p).strip()

    async def extract_page_blocks(
        self,
        image_bytes: bytes,
        hint_language: str | None = None,
    ) -> list[OCRPageBlock]:
        pages = await self.parse_document(image_bytes, "page.png", "image/png", hint_language)
        return pages.get(1, [])

    async def parse_document(
        self, content: bytes, filename: str, mime_type: str, hint_language: str | None = None,
    ) -> dict[int, list[OCRPageBlock]]:
        files = [("file", (filename, content, mime_type))]
        data = {"output_format": "json"}
        if hint_language and hint_language != "und":
            data["language"] = self._to_bcp47(hint_language)
        if mime_type == "application/pdf":
            data["digital_text"] = "false"
        async with httpx.AsyncClient(timeout=30.0, transport=self._transport) as client:
            start_resp = await client.post(
                f"{self._base_url}/doc-ai/v1/job/parse",
                headers=self._headers(),
                files=files,
                data=data,
            )
            start_resp.raise_for_status()
            job_id = start_resp.json()["job_id"]

            terminal = {"completed", "partially_completed", "failed", "rejected"}
            loop = asyncio.get_running_loop()
            deadline = loop.time() + self._max_wait
            status = "queued"
            while loop.time() < deadline:
                st_resp = await client.get(
                    f"{self._base_url}/doc-ai/v1/job/{job_id}/status",
                    headers=self._headers(),
                )
                st_resp.raise_for_status()
                status = str(st_resp.json().get("status", "")).lower()
                if status in terminal:
                    break
                await asyncio.sleep(self._poll_interval)

            if status not in {"completed", "partially_completed"}:
                raise RuntimeError(f"Sarvam Vision parse job {job_id} ended with status={status}")

            result = await client.get(
                f"{self._base_url}/doc-ai/v1/job/{job_id}/results", headers=self._headers()
            )
            result.raise_for_status()
            payload = result.json()

        pages = {}
        tags = {"section-title": "heading", "title": "heading", "formula": "equation"}
        document = (payload.get("documents") or [payload])[0]
        for page in document.get("pages", []):
            blocks = []
            for item in sorted(page.get("blocks") or [], key=lambda x: x.get("reading_order") or 0):
                text = (item.get("text") or "").strip()
                if not text:
                    continue
                tag = item.get("layout_tag") or "paragraph"
                if tag.lower() in {"picture", "figure", "image", "illustration", "page-number"}:
                    # Document Intelligence supplies generated descriptions for pictures.
                    # Keep them out of the author's text, translation and spoken script.
                    continue
                box = item.get("bbox_norm") or []
                bbox = None
                if len(box) == 4 and 0 <= box[0] <= box[2] <= 1 and 0 <= box[1] <= box[3] <= 1:
                    bbox = tuple(box)
                blocks.append(OCRPageBlock(
                    type=tags.get(tag, tag), text=text, bbox=bbox, confidence=1.0,
                ))
            pages[int(page["page_num"])] = blocks
        return pages

    async def synthesize_sentences(
        self,
        sentences: list[str],
        language: str,
        voice_id: str | None = None,
    ) -> tuple[bytes, list[AlignmentSpan]]:
        norm = language.strip().lower().replace("_", "-")
        is_codemix = norm in {"hi-en", "en-hi", "enhi"}
        bcp47 = resolve_bcp47(language, TTS_BCP47, endpoint="Sarvam Bulbul v4 Flash TTS")
        speaker = voice_id or (
            DEFAULT_BULBUL_V4_SPEAKERS["enhi"]
            if is_codemix
            else DEFAULT_BULBUL_V4_SPEAKERS.get(bcp47, "shubh_enhi_ads")
        )

        pcm_all = bytearray()
        spans: list[AlignmentSpan] = []
        sample_rate = 22050
        cursor_samples = 0

        async with httpx.AsyncClient(timeout=30.0, transport=self._transport) as client:
            for idx, sentence in enumerate(sentences):
                resp = await client.post(
                    f"{self._base_url}/text-to-speech",
                    headers={**self._headers(), "Content-Type": "application/json"},
                    json={
                        "text": sentence[:2400],
                        "language_code": bcp47,
                        "model": "bulbul:v4-flash",
                        "speaker": speaker,
                        "speech_sample_rate": sample_rate,
                        "enable_preprocessing": True,
                    },
                )
                resp.raise_for_status()
                wav_bytes = base64.b64decode(resp.json()["audios"][0])
                with wave.open(io.BytesIO(wav_bytes), "rb") as wf:
                    sample_rate = wf.getframerate()
                    frames = wf.readframes(wf.getnframes())
                start_ms = int(round((cursor_samples / sample_rate) * 1000))
                pcm_all.extend(frames)
                cursor_samples += len(frames) // 2
                end_ms = int(round((cursor_samples / sample_rate) * 1000))
                spans.append(
                    AlignmentSpan(
                        sentence_index=idx,
                        text=sentence,
                        start_ms=start_ms,
                        end_ms=max(start_ms + 1, end_ms),
                    )
                )

        out = io.BytesIO()
        with wave.open(out, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(sample_rate)
            wf.writeframes(bytes(pcm_all))
        return (out.getvalue(), spans)

    async def transcribe(
        self,
        audio_bytes: bytes,
        language_hint: str | None = None,
        *,
        filename: str = "clip.wav",
        content_type: str = "audio/wav",
    ) -> str:
        norm = (language_hint or "hi").strip().lower().replace("_", "-")
        is_codemix = norm in {"hi-en", "en-hi", "enhi"}
        bcp47 = resolve_bcp47(language_hint or "hi", STT_BCP47, endpoint="Sarvam Saaras v4 STT")
        data = {
            "model": "saaras:v4",
            "mode": "codemix" if is_codemix else "transcribe",
            "language_code": bcp47,
        }
        async with httpx.AsyncClient(timeout=45.0, transport=self._transport) as client:
            resp = await client.post(
                f"{self._base_url}/speech-to-text",
                headers=self._headers(),
                data=data,
                files={"file": (filename, audio_bytes, content_type)},
            )
            resp.raise_for_status()
            return str(resp.json().get("transcript", "")).strip()

    async def embed_texts(self, texts: list[str]) -> list[list[float]]:
        async with httpx.AsyncClient(timeout=25.0, transport=self._transport) as client:
            resp = await client.post(
                f"{self._base_url}/v2/embeddings",
                headers={**self._headers(), "Content-Type": "application/json"},
                json={"model": "embeddinggemma-2", "input": texts},
            )
            resp.raise_for_status()
            items = sorted(resp.json()["data"], key=lambda item: item["index"])
            if [item["index"] for item in items] != list(range(len(texts))):
                raise ValueError("Incomplete embedding response")
            return [list(item["embedding"]) for item in items]
