from __future__ import annotations

import io
import wave

import httpx

from providers.base import AlignmentSpan


def _wrap_pcm16_wav(pcm_bytes: bytes, sample_rate: int) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm_bytes)
    return buf.getvalue()


class CartesiaTTSProvider:
    """Global TTS adapter backed by Cartesia Sonic HTTP API (`/tts/bytes`)."""

    provider_name = "cartesia"

    def __init__(
        self,
        api_key: str,
        *,
        model_id: str = "sonic-english",
        default_voice_id: str = "a0e99841-438c-4a64-b679-ae501e7d6091",
        sample_rate: int = 22050,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._api_key = api_key
        self._model_id = model_id
        self._default_voice_id = default_voice_id
        self._sample_rate = sample_rate
        self._transport = transport

    async def synthesize_sentences(
        self,
        sentences: list[str],
        language: str,
        voice_id: str | None = None,
    ) -> tuple[bytes, list[AlignmentSpan]]:
        pcm_all = bytearray()
        spans: list[AlignmentSpan] = []
        cursor_samples = 0
        chosen_voice = voice_id or self._default_voice_id

        async with httpx.AsyncClient(timeout=30.0, transport=self._transport) as client:
            for idx, sentence in enumerate(sentences):
                resp = await client.post(
                    "https://api.cartesia.ai/tts/bytes",
                    headers={
                        "X-API-Key": self._api_key,
                        "Cartesia-Version": "2024-06-10",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model_id": self._model_id,
                        "transcript": sentence,
                        "voice": {"mode": "id", "id": chosen_voice},
                        "output_format": {
                            "container": "raw",
                            "encoding": "pcm_s16le",
                            "sample_rate": self._sample_rate,
                        },
                        "language": language.lower().split("-")[0],
                    },
                )
                resp.raise_for_status()
                pcm = resp.content
                start_ms = int(round((cursor_samples / self._sample_rate) * 1000))
                pcm_all.extend(pcm)
                cursor_samples += len(pcm) // 2
                end_ms = int(round((cursor_samples / self._sample_rate) * 1000))
                spans.append(
                    AlignmentSpan(
                        sentence_index=idx,
                        text=sentence,
                        start_ms=start_ms,
                        end_ms=max(start_ms + 1, end_ms),
                    )
                )

        return (_wrap_pcm16_wav(bytes(pcm_all), self._sample_rate), spans)


class ElevenLabsTTSProvider:
    """Global TTS adapter backed by ElevenLabs HTTP API (`pcm_22050`)."""

    provider_name = "elevenlabs"

    def __init__(
        self,
        api_key: str,
        *,
        model_id: str = "eleven_multilingual_v2",
        default_voice_id: str = "21m00Tcm4TlvDq8ikWAM",
        sample_rate: int = 22050,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._api_key = api_key
        self._model_id = model_id
        self._default_voice_id = default_voice_id
        self._sample_rate = sample_rate
        self._transport = transport

    async def synthesize_sentences(
        self,
        sentences: list[str],
        language: str,
        voice_id: str | None = None,
    ) -> tuple[bytes, list[AlignmentSpan]]:
        _ = language
        pcm_all = bytearray()
        spans: list[AlignmentSpan] = []
        cursor_samples = 0
        chosen_voice = voice_id or self._default_voice_id

        async with httpx.AsyncClient(timeout=30.0, transport=self._transport) as client:
            for idx, sentence in enumerate(sentences):
                resp = await client.post(
                    f"https://api.elevenlabs.io/v1/text-to-speech/{chosen_voice}",
                    params={"output_format": f"pcm_{self._sample_rate}"},
                    headers={
                        "xi-api-key": self._api_key,
                        "Content-Type": "application/json",
                    },
                    json={"text": sentence, "model_id": self._model_id},
                )
                resp.raise_for_status()
                pcm = resp.content
                start_ms = int(round((cursor_samples / self._sample_rate) * 1000))
                pcm_all.extend(pcm)
                cursor_samples += len(pcm) // 2
                end_ms = int(round((cursor_samples / self._sample_rate) * 1000))
                spans.append(
                    AlignmentSpan(
                        sentence_index=idx,
                        text=sentence,
                        start_ms=start_ms,
                        end_ms=max(start_ms + 1, end_ms),
                    )
                )

        return (_wrap_pcm16_wav(bytes(pcm_all), self._sample_rate), spans)
