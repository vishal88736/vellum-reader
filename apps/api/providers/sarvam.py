from __future__ import annotations

import base64
import io
import wave

import httpx

from providers.base import AlignmentSpan

SARVAM_API_BASE = "https://api.sarvam.ai"

BCP47_LOCALE: dict[str, str] = {
    "hi": "hi-IN",
    "bn": "bn-IN",
    "ta": "ta-IN",
    "te": "te-IN",
    "mr": "mr-IN",
    "gu": "gu-IN",
    "kn": "kn-IN",
    "ml": "ml-IN",
    "pa": "pa-IN",
    "or": "od-IN",
    "sa": "hi-IN",
    "en": "en-IN",
    "hi-en": "hi-IN",
    "en-hi": "hi-IN",
    "enhi": "hi-IN",
}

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
    """Sarvam AI adapter for Bulbul v4 Flash TTS and Saaras v4 STT (Indic + code-mixed speech)."""

    provider_name = "sarvam"

    def __init__(self, api_key: str) -> None:
        self._api_key = api_key

    def _headers(self) -> dict[str, str]:
        return {"api-subscription-key": self._api_key}

    async def synthesize_sentences(
        self,
        sentences: list[str],
        language: str,
        voice_id: str | None = None,
    ) -> tuple[bytes, list[AlignmentSpan]]:
        norm = language.lower()
        is_codemix = norm in {"hi-en", "en-hi", "enhi"}
        bcp47 = BCP47_LOCALE.get(norm.split("-")[0] if not is_codemix else norm, "hi-IN")
        speaker = voice_id or (
            DEFAULT_BULBUL_V4_SPEAKERS["enhi"]
            if is_codemix
            else DEFAULT_BULBUL_V4_SPEAKERS.get(bcp47, "shubh_enhi_ads")
        )

        pcm_all = bytearray()
        spans: list[AlignmentSpan] = []
        sample_rate = 22050
        cursor_samples = 0

        async with httpx.AsyncClient(timeout=30.0) as client:
            for idx, sentence in enumerate(sentences):
                resp = await client.post(
                    f"{SARVAM_API_BASE}/text-to-speech",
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
    ) -> str:
        norm = (language_hint or "hi").lower()
        is_codemix = norm in {"hi-en", "en-hi", "enhi"}
        bcp47 = BCP47_LOCALE.get(norm if is_codemix else norm.split("-")[0], "hi-IN")
        data = {
            "model": "saaras:v4",
            "mode": "codemix" if is_codemix else "transcribe",
            "language_code": bcp47,
        }
        async with httpx.AsyncClient(timeout=45.0) as client:
            resp = await client.post(
                f"{SARVAM_API_BASE}/speech-to-text",
                headers=self._headers(),
                data=data,
                files={"file": ("clip.wav", audio_bytes, "audio/wav")},
            )
            resp.raise_for_status()
            return str(resp.json().get("transcript", "")).strip()
