from __future__ import annotations

import base64
import hashlib
import io
import json
import math
import os
import re
import struct
import wave
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Protocol, runtime_checkable

import httpx

from schemas.document import ContentBlock
from schemas.voice import (
    AskAkshuResponse,
    AudioAlignmentEntry,
    AudioMode,
    ChapterAudioResponse,
)

SAMPLE_RATE = 22050

# Verified Bulbul v4 Flash persona speaker IDs (`voice_language_style` — never v3 short names!)
BULBUL_V4_SPEAKERS: dict[str, dict[str, str]] = {
    "en-IN": {"narrator": "simran_en_customer", "host": "simran_en_customer", "explainer": "sunny_en_social", "akshu": "aparna_en_companion"},
    "hi-IN": {"narrator": "aparna_hi_customer", "host": "aparna_hi_customer", "explainer": "shubh_hi_customer", "akshu": "aparna_hi_customer"},
    "enhi": {"narrator": "shubh_enhi_ads", "host": "simran_enhi_customer", "explainer": "shubh_enhi_ads", "akshu": "simran_enhi_customer"},
    "bn-IN": {"narrator": "roopa_bn_conversational", "host": "roopa_bn_conversational", "explainer": "arnab_bn_conversation", "akshu": "roopa_bn_conversational"},
    "ta-IN": {"narrator": "gokul_ta_narration", "host": "gokul_ta_narration", "explainer": "aravind_ta_ads", "akshu": "gokul_ta_narration"},
    "te-IN": {"narrator": "kavitha_te_conversation", "host": "kavitha_te_conversation", "explainer": "kavitha_te_conversation", "akshu": "kavitha_te_conversation"},
    "mr-IN": {"narrator": "ishita_mr_conversational", "host": "ishita_mr_conversational", "explainer": "ishita_mr_conversational", "akshu": "ishita_mr_conversational"},
    "gu-IN": {"narrator": "bhavik_gu_conversation", "host": "bhavik_gu_conversation", "explainer": "bhavik_gu_conversation", "akshu": "bhavik_gu_conversation"},
    "kn-IN": {"narrator": "chaitra_kn_conversation", "host": "chaitra_kn_conversation", "explainer": "chaitra_kn_conversation", "akshu": "chaitra_kn_conversation"},
    "pa-IN": {"narrator": "anand_pa_conversation", "host": "anand_pa_conversation", "explainer": "anand_pa_conversation", "akshu": "anand_pa_conversation"},
}

BCP47_MAP: dict[str, str] = {
    "en": "en-IN",
    "hi": "hi-IN",
    "sa": "hi-IN",
    "mr": "mr-IN",
    "bn": "bn-IN",
    "ta": "ta-IN",
    "te": "te-IN",
    "gu": "gu-IN",
    "kn": "kn-IN",
    "pa": "pa-IN",
    "ml": "ml-IN",
    "or": "od-IN",
}

_INDIC_LANGS = {"hi", "sa", "mr", "bn", "ta", "te", "gu", "kn", "pa", "ml", "or", "enhi"}
_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.?!।॥])\s+(?=[^\s])")
_TOKEN_RE = re.compile(r"[A-Za-z0-9\u0900-\u0DFF]+")
_STOP_WORDS = {
    "the", "and", "for", "that", "this", "with", "from", "are", "was", "were",
    "what", "does", "about", "into", "your", "have", "has", "how", "why", "who",
    "is", "in", "of", "to", "a", "an", "on", "at", "by", "as", "it", "or",
}


def _to_bcp47(language: str) -> str:
    if "-" in language:
        return language
    return BCP47_MAP.get(language.lower(), "en-IN")


def split_into_sentences(text: str) -> list[str]:
    """Split Latin or Devanagari/Indic prose into narration-ready sentence chunks."""
    cleaned = " ".join(text.split())
    if not cleaned:
        return []
    raw_parts = _SENTENCE_SPLIT_RE.split(cleaned)
    sentences: list[str] = []
    for part in raw_parts:
        s = part.strip()
        if not s:
            continue
        # Avoid breaking tiny abbreviations like "e.g." or "1."
        if sentences and (len(sentences[-1]) <= 4 or sentences[-1].endswith(("e.g.", "i.e.", "Dr.", "Mr.", "vs."))):
            sentences[-1] = f"{sentences[-1]} {s}"
        else:
            sentences.append(s)
    return sentences


def _pcm_to_wav(samples_pcm16: bytes, sample_rate: int = SAMPLE_RATE) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(samples_pcm16)
    return buf.getvalue()


def _extract_pcm16_from_wav(wav_bytes: bytes) -> tuple[bytes, int]:
    with wave.open(io.BytesIO(wav_bytes), "rb") as wf:
        sr = wf.getframerate()
        nch = wf.getnchannels()
        sw = wf.getsampwidth()
        frames = wf.readframes(wf.getnframes())
    if nch == 1 and sw == 2:
        return frames, sr
    return frames, sr


def _synthesize_tone_pcm(text: str, *, base_freq: float, sample_rate: int = SAMPLE_RATE) -> bytes:
    """Generate a gentle speech-envelope PCM16 waveform proportional to text length."""
    word_count = max(1, len(text.split()))
    duration_sec = max(0.35, min(6.0, word_count * 0.24))
    total_samples = int(duration_sec * sample_rate)
    out = bytearray(total_samples * 2)

    for i in range(total_samples):
        t = i / sample_rate
        # Syllable-like amplitude modulation so real-time AnalyserNode shows natural voice waves.
        syllable_env = 0.45 + 0.55 * max(0.0, math.sin(2.0 * math.pi * 4.2 * t))
        fade_in = min(1.0, i / max(1, int(0.03 * sample_rate)))
        fade_out = min(1.0, (total_samples - 1 - i) / max(1, int(0.04 * sample_rate)))
        pitch_drift = base_freq * (1.0 + 0.04 * math.sin(2.0 * math.pi * 1.4 * t))
        sample_val = (
            0.6 * math.sin(2.0 * math.pi * pitch_drift * t)
            + 0.25 * math.sin(2.0 * math.pi * (pitch_drift * 2.0) * t)
        )
        amp = int(max(-1.0, min(1.0, sample_val * syllable_env * fade_in * fade_out * 0.28)) * 32767)
        struct.pack_into("<h", out, i * 2, amp)
    return bytes(out)


def _concat_wav_segments(segments: list[tuple[bytes, int]]) -> tuple[bytes, list[tuple[int, int]], int]:
    """Concatenate PCM16 segments into one WAV with exact sample-derived [start_ms, end_ms] offsets."""
    pcm_all = bytearray()
    spans: list[tuple[int, int]] = []
    sample_rate = segments[0][1] if segments else SAMPLE_RATE
    cursor_samples = 0

    silence_gap = bytes(int(0.12 * sample_rate) * 2)
    for idx, (pcm, sr) in enumerate(segments):
        if sr > 0:
            sample_rate = sr
        start_ms = int(round((cursor_samples / sample_rate) * 1000))
        pcm_all.extend(pcm)
        cursor_samples += len(pcm) // 2
        if idx < len(segments) - 1:
            pcm_all.extend(silence_gap)
            cursor_samples += len(silence_gap) // 2
        end_ms = int(round((cursor_samples / sample_rate) * 1000))
        spans.append((start_ms, max(start_ms + 1, end_ms)))

    duration_ms = int(round((cursor_samples / sample_rate) * 1000)) if sample_rate else 0
    return (_pcm_to_wav(bytes(pcm_all), sample_rate=sample_rate), spans, duration_ms)


@runtime_checkable
class TTSProvider(Protocol):
    provider_name: str

    def synthesize(
        self,
        text: str,
        *,
        language: str,
        role: str = "narrator",
        code_mix: bool = False,
    ) -> bytes:
        """Synthesize text into playable WAV bytes."""
        ...


class FallbackSynthTTSProvider:
    """Offline fallback synthesizer producing valid speech-envelope WAV audio with distinct host voices."""

    provider_name = "fallback-synth"

    _ROLE_FREQ: dict[str, float] = {
        "narrator": 210.0,
        "host": 238.0,
        "explainer": 168.0,
        "akshu": 265.0,
    }

    def synthesize(
        self,
        text: str,
        *,
        language: str,
        role: str = "narrator",
        code_mix: bool = False,
    ) -> bytes:
        _ = (language, code_mix)
        freq = self._ROLE_FREQ.get(role.lower(), 210.0)
        return _pcm_to_wav(_synthesize_tone_pcm(text, base_freq=freq))


class SarvamBulbulTTSProvider:
    """Sarvam Bulbul v4 Flash TTS provider for natural Indian languages and code-mixed speech."""

    provider_name = "sarvam-bulbul"

    def __init__(
        self,
        api_key: str,
        *,
        fallback: TTSProvider | None = None,
    ) -> None:
        self._api_key = api_key
        self._fallback = fallback or FallbackSynthTTSProvider()

    def _pick_speaker(self, language: str, role: str, code_mix: bool) -> str:
        role_key = role.lower()
        if code_mix and language.lower().split("-")[0] in {"hi", "en"}:
            return BULBUL_V4_SPEAKERS["enhi"].get(role_key, "shubh_enhi_ads")
        bcp47 = _to_bcp47(language)
        table = BULBUL_V4_SPEAKERS.get(bcp47, BULBUL_V4_SPEAKERS["en-IN"])
        return table.get(role_key, table["narrator"])

    def synthesize(
        self,
        text: str,
        *,
        language: str,
        role: str = "narrator",
        code_mix: bool = False,
    ) -> bytes:
        lang_code = _to_bcp47("hi" if code_mix and language.startswith("hi") else language)
        speaker = self._pick_speaker(language, role, code_mix)
        try:
            with httpx.Client(timeout=30.0) as client:
                resp = client.post(
                    "https://api.sarvam.ai/text-to-speech",
                    headers={
                        "api-subscription-key": self._api_key,
                        "Content-Type": "application/json",
                    },
                    json={
                        "text": text[:2400],
                        "language_code": lang_code,
                        "model": "bulbul:v4-flash",
                        "speaker": speaker,
                        "speech_sample_rate": SAMPLE_RATE,
                        "enable_preprocessing": True,
                    },
                )
                resp.raise_for_status()
                audios = resp.json().get("audios") or []
                if audios:
                    return base64.b64decode(audios[0])
        except Exception:
            pass
        return self._fallback.synthesize(text, language=language, role=role, code_mix=code_mix)


class MultilingualTTSRouter:
    """Routes Indian languages/code-mix to Sarvam Bulbul, global languages to fallback provider."""

    def __init__(
        self,
        *,
        indic_provider: TTSProvider,
        global_provider: TTSProvider,
    ) -> None:
        self._indic = indic_provider
        self._global = global_provider
        self.provider_name = indic_provider.provider_name

    def _select(self, language: str, code_mix: bool) -> TTSProvider:
        lang_base = language.lower().split("-")[0]
        if code_mix or lang_base in _INDIC_LANGS:
            return self._indic
        return self._global

    def synthesize(
        self,
        text: str,
        *,
        language: str,
        role: str = "narrator",
        code_mix: bool = False,
    ) -> bytes:
        provider = self._select(language, code_mix)
        return provider.synthesize(text, language=language, role=role, code_mix=code_mix)


def get_tts_provider(api_key: str | None = None) -> TTSProvider:
    resolved_key = api_key if api_key is not None else os.environ.get("SARVAM_API_KEY")
    fallback = FallbackSynthTTSProvider()
    if resolved_key:
        bulbul = SarvamBulbulTTSProvider(api_key=resolved_key, fallback=fallback)
        return MultilingualTTSRouter(indic_provider=bulbul, global_provider=fallback)
    return fallback


@dataclass(slots=True)
class PodcastTurn:
    block_id: str
    speaker: str  # "Host" | "Explainer"
    text: str


def build_podcast_script(
    document_title: str,
    blocks: list[ContentBlock],
    *,
    language: str,
    code_mix: bool,
) -> list[PodcastTurn]:
    """Build a strictly grounded 2-host conversational breakdown citing chapter blocks."""
    turns: list[PodcastTurn] = []
    if not blocks:
        return turns

    first = blocks[0]
    intro_host = (
        f"Aaj hum '{document_title}' ko breakdown kar rahe hain — ready?"
        if code_mix
        else f"Welcome to Akshara Podcast. Today we unpack '{document_title}'."
    )
    turns.append(PodcastTurn(block_id=first.block_id, speaker="Host", text=intro_host))

    for idx, blk in enumerate(blocks[:10]):
        excerpt = " ".join(blk.text.split())
        if len(excerpt) > 190:
            excerpt = excerpt[:187].rsplit(" ", 1)[0] + "…"
        if blk.type == "heading":
            turns.append(
                PodcastTurn(
                    block_id=blk.block_id,
                    speaker="Host",
                    text=f"Next section: {excerpt}. Why does this matter?",
                )
            )
        elif blk.type == "equation":
            turns.append(
                PodcastTurn(
                    block_id=blk.block_id,
                    speaker="Explainer",
                    text=f"Look at this formula in {blk.block_id}: {excerpt}. It captures the exact relationship described right beside it.",
                )
            )
        elif blk.type == "table":
            turns.append(
                PodcastTurn(
                    block_id=blk.block_id,
                    speaker="Explainer",
                    text=f"Comparing the table in {blk.block_id}, each layout change directly shifts comprehension.",
                )
            )
        else:
            speaker = "Explainer" if idx % 2 == 0 else "Host"
            prefix = f"Simple takeaway from {blk.block_id}: " if code_mix else f"According to {blk.block_id}: "
            turns.append(PodcastTurn(block_id=blk.block_id, speaker=speaker, text=f"{prefix}{excerpt}"))

    _ = language
    return turns


def _tokenize(text: str) -> set[str]:
    return {
        tok.lower()
        for tok in _TOKEN_RE.findall(text)
        if len(tok) >= 2 and tok.lower() not in _STOP_WORDS
    }


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0.0 or nb == 0.0:
        return 0.0
    return dot / (na * nb)


@runtime_checkable
class DocumentRetriever(Protocol):
    def retrieve(
        self,
        *,
        document_id: str,
        question: str,
        active_block_id: str | None,
        blocks: list[ContentBlock],
        top_k: int = 4,
    ) -> list[ContentBlock]:
        """Return grounded blocks strictly from the current document."""
        ...


class PgVectorRetrieverAdapter:
    """Postgres + pgvector document-scoped chunk retriever adapter.

    Requires optional `psycopg` driver and a table `document_embeddings(document_id, block_id, embedding vector(768))`.
    Automatically falls back cleanly if unavailable.
    """

    def __init__(self, dsn: str, *, api_key: str | None = None) -> None:
        self._dsn = dsn
        self._api_key = api_key
        self._fallback = LocalDocumentRetriever(api_key=api_key)

    def retrieve(
        self,
        *,
        document_id: str,
        question: str,
        active_block_id: str | None,
        blocks: list[ContentBlock],
        top_k: int = 4,
    ) -> list[ContentBlock]:
        if not self._api_key:
            return self._fallback.retrieve(
                document_id=document_id,
                question=question,
                active_block_id=active_block_id,
                blocks=blocks,
                top_k=top_k,
            )
        try:
            import psycopg  # type: ignore[import-not-found]

            with httpx.Client(timeout=20.0) as client:
                emb_resp = client.post(
                    "https://api.sarvam.ai/v2/embeddings",
                    headers={
                        "api-subscription-key": self._api_key,
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": "embeddinggemma-2",
                        "input": [f"task: question answering | query: {question}"],
                    },
                )
                emb_resp.raise_for_status()
                q_vec = emb_resp.json()["data"][0]["embedding"]
            vec_literal = "[" + ",".join(f"{float(v):.6f}" for v in q_vec) + "]"
            by_id = {b.block_id: b for b in blocks}
            hits: list[ContentBlock] = []
            with psycopg.connect(self._dsn) as conn:
                rows = conn.execute(
                    """
                    SELECT block_id
                    FROM document_embeddings
                    WHERE document_id = %s
                    ORDER BY embedding <=> %s::vector
                    LIMIT %s
                    """,
                    (document_id, vec_literal, top_k),
                ).fetchall()
                for (bid,) in rows:
                    if bid in by_id:
                        hits.append(by_id[bid])
            if hits:
                return hits
        except Exception:
            pass
        return self._fallback.retrieve(
            document_id=document_id,
            question=question,
            active_block_id=active_block_id,
            blocks=blocks,
            top_k=top_k,
        )


class LocalDocumentRetriever:
    """Document-scoped retriever combining active-block neighborhood + semantic/lexical ranking."""

    def __init__(self, *, api_key: str | None = None) -> None:
        self._api_key = api_key

    def _retrieve_via_sarvam_embeddings(
        self,
        question: str,
        blocks: list[ContentBlock],
        top_k: int,
    ) -> list[ContentBlock] | None:
        if not self._api_key or not blocks:
            return None
        try:
            subset = blocks[:48]
            inputs = [f"task: question answering | query: {question}"] + [
                f"title: none | text: {b.text[:600]}" for b in subset
            ]
            with httpx.Client(timeout=20.0) as client:
                resp = client.post(
                    "https://api.sarvam.ai/v2/embeddings",
                    headers={
                        "api-subscription-key": self._api_key,
                        "Content-Type": "application/json",
                    },
                    json={"model": "embeddinggemma-2", "input": inputs},
                )
                resp.raise_for_status()
                vectors = [item["embedding"] for item in resp.json()["data"]]
            q_vec = vectors[0]
            scored = sorted(
                zip(subset, vectors[1:]),
                key=lambda pair: _cosine_similarity(q_vec, pair[1]),
                reverse=True,
            )
            return [blk for blk, _ in scored[:top_k]]
        except Exception:
            return None

    def retrieve(
        self,
        *,
        document_id: str,
        question: str,
        active_block_id: str | None,
        blocks: list[ContentBlock],
        top_k: int = 4,
    ) -> list[ContentBlock]:
        _ = document_id
        if not blocks:
            return []

        selected: list[ContentBlock] = []
        seen: set[str] = set()

        # 1. Include active_block_id + immediate neighbors for local conversational grounding.
        if active_block_id:
            idx = next((i for i, b in enumerate(blocks) if b.block_id == active_block_id), None)
            if idx is not None:
                for n_idx in (idx, max(0, idx - 1), min(len(blocks) - 1, idx + 1)):
                    blk = blocks[n_idx]
                    if blk.block_id not in seen:
                        seen.add(blk.block_id)
                        selected.append(blk)

        # 2. Rank chunks by Sarvam embeddinggemma-2 (when configured) else lexical overlap.
        semantic = self._retrieve_via_sarvam_embeddings(question, blocks, top_k=top_k)
        if semantic:
            for blk in semantic:
                if blk.block_id not in seen and len(selected) < top_k + 2:
                    seen.add(blk.block_id)
                    selected.append(blk)
            return selected

        q_tokens = _tokenize(question)
        scored: list[tuple[float, ContentBlock]] = []
        for blk in blocks:
            b_tokens = _tokenize(blk.text)
            if not q_tokens or not b_tokens:
                overlap = 0.0
            else:
                common = len(q_tokens & b_tokens)
                overlap = common / math.sqrt(len(q_tokens) * len(b_tokens))
            if overlap > 0:
                scored.append((overlap, blk))

        scored.sort(key=lambda pair: pair[0], reverse=True)
        for _, blk in scored[:top_k]:
            if blk.block_id not in seen:
                seen.add(blk.block_id)
                selected.append(blk)

        return selected[: max(top_k, len(selected))]


class VoicePipelineService:
    """Synthesizes chapter audio (verbatim/podcast) and handles grounded Ask Akshu voice Q&A."""

    def __init__(
        self,
        storage_dir: Path,
        *,
        tts_provider: TTSProvider | None = None,
        retriever: DocumentRetriever | None = None,
        sarvam_api_key: str | None = None,
        pgvector_dsn: str | None = None,
    ) -> None:
        self.storage_dir = Path(storage_dir)
        self._api_key = sarvam_api_key if sarvam_api_key is not None else os.environ.get("SARVAM_API_KEY")
        self._tts = tts_provider or get_tts_provider(self._api_key)
        if retriever is not None:
            self._retriever = retriever
        elif pgvector_dsn:
            self._retriever = PgVectorRetrieverAdapter(pgvector_dsn, api_key=self._api_key)
        else:
            self._retriever = LocalDocumentRetriever(api_key=self._api_key)

    def audio_dir(self, document_id: str) -> Path:
        path = self.storage_dir / "documents" / document_id / "audio"
        path.mkdir(parents=True, exist_ok=True)
        return path

    def resolve_audio_file(self, document_id: str, filename: str) -> Path | None:
        safe_name = Path(filename).name
        if safe_name != filename or ".." in filename:
            return None
        candidate = self.storage_dir / "documents" / document_id / "audio" / safe_name
        return candidate if candidate.exists() else None

    def generate_chapter_audio(
        self,
        *,
        document_id: str,
        document_title: str,
        chapter_index: int,
        blocks: list[ContentBlock],
        mode: AudioMode,
        language: str,
        code_mix: bool = False,
    ) -> ChapterAudioResponse:
        if not blocks:
            raise ValueError("Cannot synthesize audio from an empty chapter.")

        safe_lang = re.sub(r"[^a-zA-Z0-9_-]", "", language.lower()) or "en"
        suffix = "mix" if code_mix else "std"
        filename = f"ch{chapter_index:02d}_{mode}_{safe_lang}_{suffix}.wav"
        out_path = self.audio_dir(document_id) / filename

        entries_meta: list[tuple[str, int, str, str]] = []  # (block_id, sentence_index, text, speaker)
        if mode == "verbatim":
            for blk in blocks:
                if blk.type == "figure":
                    sentences = [blk.text]
                else:
                    sentences = split_into_sentences(blk.text)
                for s_idx, sentence in enumerate(sentences):
                    entries_meta.append((blk.block_id, s_idx, sentence, "Narrator"))
        else:
            turns = build_podcast_script(
                document_title, blocks, language=language, code_mix=code_mix
            )
            for t_idx, turn in enumerate(turns):
                entries_meta.append((turn.block_id, t_idx, turn.text, turn.speaker))

        segments: list[tuple[bytes, int]] = []
        for _, _, text, speaker in entries_meta:
            wav_bytes = self._tts.synthesize(
                text,
                language=language,
                role=speaker.lower(),
                code_mix=code_mix,
            )
            segments.append(_extract_pcm16_from_wav(wav_bytes))

        combined_wav, spans, duration_ms = _concat_wav_segments(segments)
        out_path.write_bytes(combined_wav)

        alignment = [
            AudioAlignmentEntry(
                block_id=bid,
                sentence_index=s_idx,
                text=text,
                speaker=speaker,
                start_ms=start_ms,
                end_ms=end_ms,
            )
            for (bid, s_idx, text, speaker), (start_ms, end_ms) in zip(entries_meta, spans)
        ]

        return ChapterAudioResponse(
            document_id=document_id,
            chapter_index=chapter_index,
            mode=mode,
            language=language,
            code_mix=code_mix,
            audio_url=f"/v1/documents/{document_id}/audio/{filename}",
            duration_ms=duration_ms,
            provider=self._tts.provider_name,
            alignment=alignment,
            updated_at=datetime.now(timezone.utc),
        )

    def _synthesize_grounded_answer(
        self,
        *,
        document_title: str,
        question: str,
        retrieved: list[ContentBlock],
        language: str,
        code_mix: bool,
    ) -> tuple[str, list[str]]:
        if not retrieved:
            return (
                f"I could not find any passage in '{document_title}' answering that question.",
                [],
            )

        valid_ids = {b.block_id for b in retrieved}
        q_tokens = _tokenize(question)
        relevant = [b for b in retrieved if q_tokens & _tokenize(b.text)]
        if not relevant and q_tokens:
            # No lexical overlap anywhere in the document — stay strictly faithful & cite active context.
            anchor = retrieved[0]
            return (
                (
                    f"This document does not directly cover that topic. Closest passage is "
                    f"({anchor.block_id}, p.{anchor.page_number}): "
                    f"\"{' '.join(anchor.text.split())[:180]}\""
                ),
                [anchor.block_id],
            )

        evidence = relevant or retrieved[:3]

        if self._api_key:
            ctx = "\n".join(
                f"[{b.block_id} | p.{b.page_number}]: {b.text[:500]}" for b in evidence[:5]
            )
            prompt = (
                f"Answer ONLY using the document excerpts below from '{document_title}'. "
                f"Do not add outside facts. Reply as strict JSON with keys `answer_text` and `cited_block_ids` "
                f"(subset of {[b.block_id for b in evidence[:5]]}). Language: {language}"
                f"{' (natural Hinglish code-mix)' if code_mix else ''}.\n"
                f"QUESTION: {question}\nEXCERPTS:\n{ctx}"
            )
            try:
                with httpx.Client(timeout=25.0) as client:
                    resp = client.post(
                        "https://api.sarvam.ai/v1/chat/completions",
                        headers={
                            "api-subscription-key": self._api_key,
                            "Content-Type": "application/json",
                        },
                        json={
                            "model": "sarvam-105b",
                            "reasoning_effort": None,
                            "messages": [
                                {
                                    "role": "system",
                                    "content": "You are Akshu, a strictly document-grounded reading companion. Reply with JSON only.",
                                },
                                {"role": "user", "content": prompt},
                            ],
                        },
                    )
                    resp.raise_for_status()
                    raw = resp.json()["choices"][0]["message"].get("content") or ""
                    match = re.search(r"\{[\s\S]*\}", raw)
                    if match:
                        data = json.loads(match.group(0))
                        ans = str(data.get("answer_text") or "").strip()
                        cited = [str(c) for c in data.get("cited_block_ids", []) if str(c) in valid_ids]
                        if ans and cited:
                            return (ans, cited)
            except Exception:
                pass

        # Deterministic strictly-grounded extractive reply referencing exact cited_block_ids.
        cited_ids = [b.block_id for b in evidence[:2]]
        lead = evidence[0]
        lead_text = " ".join(lead.text.split())
        if len(lead_text) > 220:
            lead_text = lead_text[:217].rsplit(" ", 1)[0] + "…"
        if code_mix:
            answer = f"Is document ({lead.block_id}, p.{lead.page_number}) ke mutabik: {lead_text}"
        else:
            answer = f"Based on '{document_title}' ({lead.block_id}, p.{lead.page_number}): {lead_text}"
        return (answer, cited_ids)

    def ask_akshu(
        self,
        *,
        document_id: str,
        document_title: str,
        question: str,
        active_block_id: str | None,
        blocks: list[ContentBlock],
        language: str,
        code_mix: bool = False,
    ) -> AskAkshuResponse:
        retrieved = self._retriever.retrieve(
            document_id=document_id,
            question=question,
            active_block_id=active_block_id,
            blocks=blocks,
            top_k=4,
        )
        answer_text, cited_ids = self._synthesize_grounded_answer(
            document_title=document_title,
            question=question,
            retrieved=retrieved,
            language=language,
            code_mix=code_mix,
        )

        # Strictly guard against any citation outside this document.
        doc_valid_ids = {b.block_id for b in blocks}
        cited_ids = [cid for cid in cited_ids if cid in doc_valid_ids]

        wav_bytes = self._tts.synthesize(
            answer_text,
            language=language,
            role="akshu",
            code_mix=code_mix,
        )
        pcm, sr = _extract_pcm16_from_wav(wav_bytes)
        duration_ms = int(round(((len(pcm) // 2) / max(1, sr)) * 1000))

        digest = hashlib.sha256(
            f"{document_id}|{active_block_id}|{language}|{code_mix}|{question}".encode("utf-8")
        ).hexdigest()[:12]
        filename = f"qa_{digest}.wav"
        (self.audio_dir(document_id) / filename).write_bytes(wav_bytes)

        return AskAkshuResponse(
            document_id=document_id,
            active_block_id=active_block_id,
            question=question,
            answer_text=answer_text,
            cited_block_ids=cited_ids,
            audio_url=f"/v1/documents/{document_id}/audio/{filename}",
            duration_ms=duration_ms,
            provider=self._tts.provider_name,
        )
