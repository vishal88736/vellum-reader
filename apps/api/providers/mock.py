from __future__ import annotations

import hashlib
import io
import json
import math
import struct
import wave
from typing import Any, AsyncIterator, TypeVar

from PIL import Image, ImageDraw
from pydantic import BaseModel

from providers.base import (
    AlignmentSpan,
    OCRPageBlock,
    enforce_no_text_constraint,
)

SchemaT = TypeVar("SchemaT", bound=BaseModel)


def _mock_wav_for_sentences(sentences: list[str], *, sample_rate: int = 16000) -> tuple[bytes, list[AlignmentSpan]]:
    pcm = bytearray()
    spans: list[AlignmentSpan] = []
    cursor_samples = 0

    for idx, sentence in enumerate(sentences):
        duration_sec = max(0.25, min(2.0, len(sentence.split()) * 0.14))
        count = int(duration_sec * sample_rate)
        start_ms = int(round((cursor_samples / sample_rate) * 1000))
        freq = 220.0 + (idx % 3) * 28.0
        for i in range(count):
            t = i / sample_rate
            amp = int(math.sin(2.0 * math.pi * freq * t) * 0.18 * 32767)
            pcm.extend(struct.pack("<h", amp))
        cursor_samples += count
        end_ms = int(round((cursor_samples / sample_rate) * 1000))
        spans.append(
            AlignmentSpan(
                sentence_index=idx,
                text=sentence,
                start_ms=start_ms,
                end_ms=max(start_ms + 1, end_ms),
            )
        )

    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(bytes(pcm))
    return (buf.getvalue(), spans)


def _mock_embed(text: str, dim: int = 64) -> list[float]:
    digest = hashlib.sha256(text.encode("utf-8")).digest()
    raw = [((digest[i % len(digest)] / 255.0) * 2.0 - 1.0) for i in range(dim)]
    norm = math.sqrt(sum(v * v for v in raw)) or 1.0
    return [round(v / norm, 6) for v in raw]


class MockLLMProvider:
    """Deterministic zero-cost LLM mock supporting strict Pydantic validation on generate_json."""

    provider_name = "mock-llm"

    def __init__(self, *, canned_json: str | dict[str, Any] | None = None) -> None:
        self._canned_json = canned_json

    async def generate_json(
        self,
        prompt: str,
        schema: type[SchemaT],
        system_prompt: str = "",
    ) -> SchemaT:
        _ = system_prompt
        if self._canned_json is not None:
            raw = (
                self._canned_json
                if isinstance(self._canned_json, str)
                else json.dumps(self._canned_json)
            )
            return schema.model_validate_json(raw)

        # Extract JSON block directly from prompt when passed by tests/callers, else synthesize minimal defaults.
        stripped = prompt.strip()
        if stripped.startswith("{") and stripped.endswith("}"):
            return schema.model_validate_json(stripped)

        synthesized: dict[str, Any] = {}
        for name, field in schema.model_fields.items():
            if field.is_required():
                ann = str(field.annotation)
                if "int" in ann:
                    synthesized[name] = 1
                elif "float" in ann:
                    synthesized[name] = 0.5
                elif "bool" in ann:
                    synthesized[name] = False
                elif "list" in ann:
                    synthesized[name] = []
                else:
                    synthesized[name] = f"mock_{name}"
        return schema.model_validate(synthesized)

    async def stream_text(self, prompt: str, context: str = "") -> AsyncIterator[str]:
        summary = f"Grounded mock reply for '{prompt[:60]}'"
        if context:
            summary += f" (context: {context[:80].strip()})."
        for token in summary.split(" "):
            yield token + " "


class MockVisionOCRProvider:
    provider_name = "mock-ocr"

    async def extract_page_blocks(
        self,
        image_bytes: bytes,
        hint_language: str | None = None,
    ) -> list[OCRPageBlock]:
        _ = image_bytes
        if hint_language in {"hi", "sa", "mr"}:
            return [
                OCRPageBlock(
                    type="heading",
                    text="अक्षर — न क्षरति इति अक्षरः",
                    bbox=(0.1, 0.1, 0.9, 0.2),
                    confidence=0.98,
                ),
                OCRPageBlock(
                    type="paragraph",
                    text="मॉक ओसीआर देवनागरी पाठ।",
                    bbox=(0.1, 0.25, 0.9, 0.4),
                    confidence=0.96,
                ),
            ]
        return [
            OCRPageBlock(
                type="paragraph",
                text="Mock OCR extracted paragraph with clean Unicode text.",
                bbox=(0.08, 0.12, 0.92, 0.3),
                confidence=0.97,
            )
        ]


class MockImageProvider:
    provider_name = "mock-image"

    def __init__(self) -> None:
        self.last_prompt: str | None = None

    async def generate_panel(
        self,
        scene_prompt: str,
        style_preset: str,
        continuity_seed: str,
        aspect_ratio: str = "4:3",
    ) -> bytes:
        self.last_prompt = enforce_no_text_constraint(scene_prompt)
        w, h = (512, 384) if aspect_ratio == "4:3" else (384, 512)
        bg = (255, 253, 249) if style_preset == "whiteboard" else (250, 246, 238)
        img = Image.new("RGB", (w, h), bg)
        draw = ImageDraw.Draw(img)
        seed_val = hashlib.sha256(continuity_seed.encode("utf-8")).digest()[0]
        cx = 160 + (seed_val % 140)
        draw.ellipse([cx - 50, h // 2 - 50, cx + 50, h // 2 + 50], fill=(29, 77, 79), outline=(26, 25, 22), width=5)
        draw.polygon(
            [(w - 110, 80), (w - 80, 110), (w - 110, 140), (w - 140, 110)],
            fill=(232, 182, 85),
            outline=(26, 25, 22),
            width=4,
        )
        draw.rectangle([4, 4, w - 5, h - 5], outline=(26, 25, 22), width=6)
        buf = io.BytesIO()
        img.save(buf, format="WEBP", quality=80)
        return buf.getvalue()


class MockTTSProvider:
    def __init__(self, provider_name: str = "mock-tts") -> None:
        self.provider_name = provider_name

    async def synthesize_sentences(
        self,
        sentences: list[str],
        language: str,
        voice_id: str | None = None,
    ) -> tuple[bytes, list[AlignmentSpan]]:
        _ = (language, voice_id)
        return _mock_wav_for_sentences(sentences)


class MockSTTProvider:
    def __init__(self, provider_name: str = "mock-stt") -> None:
        self.provider_name = provider_name

    async def transcribe(
        self,
        audio_bytes: bytes,
        language_hint: str | None = None,
    ) -> str:
        _ = audio_bytes
        if language_hint and language_hint.lower().startswith(("hi", "sa")):
            return "अक्षर क्या होता है?"
        return "What is the key idea in this paragraph?"


class MockEmbeddingProvider:
    provider_name = "mock-embeddings"

    async def embed_texts(self, texts: list[str]) -> list[list[float]]:
        return [_mock_embed(text) for text in texts]
