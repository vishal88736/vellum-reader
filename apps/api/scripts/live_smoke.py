#!/usr/bin/env python3
"""End-to-end smoke test suite against a running Akshara FastAPI backend.

Usage:
    python apps/api/scripts/live_smoke.py --base-url http://localhost:8000
    python apps/api/scripts/live_smoke.py --base-url http://localhost:8000 --strict-live
"""

from __future__ import annotations

import argparse
import io
import math
import struct
import sys
import time
import wave
from dataclasses import dataclass

import pymupdf  # PyMuPDF
import httpx


@dataclass
class StepResult:
    name: str
    passed: bool
    latency_ms: int
    fallback_used: bool | None
    detail: str
    mock: bool = False


def build_smoke_pdf_bytes() -> bytes:
    """Create a real multi-paragraph PDF with an attention equation and definitions."""
    doc = pymupdf.open()
    page = doc.new_page(width=612, height=792)
    lines = [
        ("Attention and Calm Editorial Reflow", 18, 72),
        (
            "Long-form reading improves when dense multi-column research papers are "
            "reflowed into a single calm column with generous Indic-safe line height.",
            11,
            120,
        ),
        ("Attention(Q, K, V) = softmax(QK^T / sqrt(d_k))V", 13, 190),
        (
            "Here Q is the query vector representing what a token searches for, K is the "
            "key vector describing what each token offers, V is the value vector carrying "
            "the weighted content, and d_k denotes the dimension of each key vector.",
            11,
            240,
        ),
        (
            "Grounded citations keep every comic panel, spoken sentence, and answer "
            "linked back to its deterministic block identifier and page bounding box.",
            11,
            320,
        ),
    ]
    for text, size, y in lines:
        page.insert_textbox(pymupdf.Rect(64, y, 548, y + 60), text, fontsize=size, fontname="helv")
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


def build_speech_wav_bytes(duration_sec: float = 1.0, sample_rate: int = 16000) -> bytes:
    """Synthesize a lightweight 16kHz PCM16 speech-envelope WAV for STT smoke checks."""
    total_samples = int(duration_sec * sample_rate)
    pcm = bytearray(total_samples * 2)
    for i in range(total_samples):
        t = i / sample_rate
        env = 0.4 + 0.6 * max(0.0, math.sin(2.0 * math.pi * 3.8 * t))
        val = 0.6 * math.sin(2.0 * math.pi * 220.0 * t) + 0.25 * math.sin(2.0 * math.pi * 440.0 * t)
        sample = int(max(-1.0, min(1.0, val * env * 0.35)) * 32767)
        struct.pack_into("<h", pcm, i * 2, sample)

    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(bytes(pcm))
    return buf.getvalue()


def _print_table(results: list[StepResult]) -> None:
    headers = ("Step", "Status", "Latency", "Fallback", "Detail")
    rows = [
        (
            r.name,
            "FAIL" if not r.passed else ("MOCK" if r.mock else "PASS"),
            f"{r.latency_ms} ms",
            "-" if r.fallback_used is None else ("true" if r.fallback_used else "false"),
            r.detail[:64],
        )
        for r in results
    ]
    widths = [len(h) for h in headers]
    for row in rows:
        for i, col in enumerate(row):
            widths[i] = max(widths[i], len(col))

    def sep() -> str:
        return "+-" + "-+-".join("-" * w for w in widths) + "-+"

    def fmt(vals: tuple[str, ...]) -> str:
        return "| " + " | ".join(vals[i].ljust(widths[i]) for i in range(len(vals))) + " |"

    print(sep())
    print(fmt(headers))
    print(sep())
    for row in rows:
        print(fmt(row))
    print(sep())


def run_smoke(base_url: str, *, strict_live: bool, timeout: float) -> list[StepResult]:
    base = base_url.rstrip("/")
    results: list[StepResult] = []
    doc_id: str | None = None
    block_ids: list[str] = []
    eq_block_id: str | None = None
    first_block_id: str | None = None
    is_mock_mode = False
    img_provider = ""

    with httpx.Client(base_url=base, timeout=timeout) as client:
        # 1. Provider health
        t0 = time.monotonic()
        try:
            resp = client.get("/v1/health/providers")
            resp.raise_for_status()
            data = resp.json()
            warnings = data.get("warnings") or []
            sarvam_ok = bool(data.get("sarvam_configured"))
            mode = str(data.get("provider_mode"))
            is_mock_mode = mode != "live"
            img_provider = str(data.get("image_provider"))
            if strict_live and (mode != "live" or not sarvam_ok or warnings):
                raise AssertionError(
                    f"mode={mode} sarvam_configured={sarvam_ok} image_provider={img_provider} warnings={warnings}"
                )
            results.append(
                StepResult(
                    "1. health/providers",
                    True,
                    int((time.monotonic() - t0) * 1000),
                    None,
                    f"mode={mode} sarvam={sarvam_ok} img={img_provider} warnings={len(warnings)}",
                    mock=is_mock_mode,
                )
            )
        except Exception as exc:
            results.append(StepResult("1. health/providers", False, int((time.monotonic() - t0) * 1000), None, str(exc)))
            return results

        # 2. Upload PDF -> poll status -> verify blocks + bbox + page WebP
        t0 = time.monotonic()
        try:
            pdf_bytes = build_smoke_pdf_bytes()
            up = client.post(
                "/v1/documents/upload",
                files={"file": ("smoke_attention.pdf", pdf_bytes, "application/pdf")},
            )
            if up.status_code != 202:
                raise AssertionError(f"Expected 202, got {up.status_code}: {up.text[:160]}")
            doc_id = up.json()["document_id"]

            deadline = time.monotonic() + timeout
            status_str = "queued"
            while time.monotonic() < deadline:
                st = client.get(f"/v1/documents/{doc_id}/status")
                st.raise_for_status()
                st_data = st.json()
                status_str = st_data["status"]
                if status_str in {"ready", "failed"}:
                    break
                time.sleep(0.35)
            if status_str != "ready":
                raise AssertionError(f"Ingestion ended with status={status_str}")

            blocks_resp = client.get(f"/v1/documents/{doc_id}/blocks?chapter=0")
            blocks_resp.raise_for_status()
            items = blocks_resp.json().get("items") or []
            if not items:
                raise AssertionError("Zero content blocks returned")
            block_ids = [b["block_id"] for b in items]
            first_block_id = block_ids[0]
            eq_block_id = next(
                (b["block_id"] for b in items if b["type"] == "equation" or "Attention(" in b["text"]),
                first_block_id,
            )
            has_bbox = any(b.get("bbox") and len(b["bbox"]) == 4 for b in items)
            if not has_bbox:
                raise AssertionError("No normalized bounding boxes returned")

            page_meta = client.get(f"/v1/documents/{doc_id}/page/1")
            page_meta.raise_for_status()
            img_resp = client.get(page_meta.json()["image_url"])
            img_resp.raise_for_status()
            if img_resp.content[:4] != b"RIFF" or img_resp.content[8:12] != b"WEBP":
                raise AssertionError("Rendered page preview is not valid WebP")

            results.append(
                StepResult(
                    "2. upload+ingest+webp",
                    True,
                    int((time.monotonic() - t0) * 1000),
                    False,
                    f"{len(items)} blocks, doc={doc_id}",
                )
            )
        except Exception as exc:
            results.append(StepResult("2. upload+ingest+webp", False, int((time.monotonic() - t0) * 1000), None, str(exc)))
            return results

        # 3. Translate block
        t0 = time.monotonic()
        try:
            tl = client.post(
                f"/v1/documents/{doc_id}/translate-block",
                json={
                    "block_id": first_block_id,
                    "selection": "Attention improves calm reading.",
                    "target_language": "hi",
                },
            )
            tl.raise_for_status()
            tl_data = tl.json()
            fb = bool(tl_data.get("fallback_used", False))
            if not str(tl_data.get("translated_text") or "").strip():
                raise AssertionError("Empty translated_text")
            if strict_live and (fb or tl_data.get("provider") != "sarvam-translate"):
                raise AssertionError(f"provider={tl_data.get('provider')} fallback_used={fb}")
            tl_provider = str(tl_data.get("provider"))
            tl_mock = is_mock_mode or tl_provider.startswith(("mock-", "offline-"))
            results.append(
                StepResult(
                    "3. translate-block",
                    True,
                    int((time.monotonic() - t0) * 1000),
                    fb,
                    f"provider={tl_provider}{' (mock)' if tl_mock else ''}",
                    mock=tl_mock,
                )
            )
        except Exception as exc:
            results.append(StepResult("3. translate-block", False, int((time.monotonic() - t0) * 1000), None, str(exc)))

        # 4. Decode formula block
        t0 = time.monotonic()
        try:
            dec = client.post(f"/v1/documents/{doc_id}/blocks/{eq_block_id}/decode")
            dec.raise_for_status()
            dec_data = dec.json()
            fb = bool(dec_data.get("fallback_used", False))
            syms = dec_data.get("symbols") or []
            if not dec_data.get("summary") or not syms:
                raise AssertionError("Decode missing summary or symbols")
            if strict_live and fb:
                raise AssertionError(f"provider={dec_data.get('provider')} fallback_used=True")
            dec_provider = str(dec_data.get("provider"))
            dec_mock = is_mock_mode or dec_provider.startswith(("mock-", "offline-"))
            results.append(
                StepResult(
                    "4. decode formula",
                    True,
                    int((time.monotonic() - t0) * 1000),
                    fb,
                    f"provider={dec_provider} symbols={len(syms)}{' (mock)' if dec_mock else ''}",
                    mock=dec_mock,
                )
            )
        except Exception as exc:
            results.append(StepResult("4. decode formula", False, int((time.monotonic() - t0) * 1000), None, str(exc)))

        # 5. Comic generation -> poll -> verify provenance + WebP panels
        t0 = time.monotonic()
        try:
            cg = client.post(
                f"/v1/documents/{doc_id}/chapters/0/comic",
                json={"style": "editorial_ink", "target_language": "en", "max_panels": 3},
            )
            if cg.status_code != 202:
                raise AssertionError(f"Expected 202, got {cg.status_code}")

            deadline = time.monotonic() + timeout
            comic_job = None
            while time.monotonic() < deadline:
                poll = client.get(f"/v1/documents/{doc_id}/chapters/0/comic")
                poll.raise_for_status()
                comic_job = poll.json()
                if comic_job["status"] in {"ready", "failed"}:
                    break
                time.sleep(0.5)
            if not comic_job or comic_job["status"] != "ready" or not comic_job.get("comic"):
                raise AssertionError(f"Comic job status={comic_job.get('status') if comic_job else 'none'}")
            comic = comic_job["comic"]
            fb = bool(comic.get("fallback_used", False))
            valid_ids = set(block_ids)
            for panel in comic["panels"]:
                sids = panel.get("source_block_ids") or []
                if not sids or not set(sids).issubset(valid_ids):
                    raise AssertionError(f"Invalid source_block_ids on {panel.get('panel_id')}")
                pimg = client.get(panel["image_url"])
                pimg.raise_for_status()
                if pimg.content[:4] != b"RIFF" or pimg.content[8:12] != b"WEBP":
                    raise AssertionError(f"Panel {panel.get('panel_id')} is not valid WebP")
            if strict_live and fb:
                raise AssertionError("Comic returned fallback_used=True")
            comic_mock = is_mock_mode or img_provider.startswith("mock-")
            results.append(
                StepResult(
                    "5. comic+prism+svg",
                    True,
                    int((time.monotonic() - t0) * 1000),
                    fb,
                    f"{len(comic['panels'])} WebP panels ({'mock/procedural' if comic_mock else 'prism+svg'})",
                    mock=comic_mock,
                )
            )
        except Exception as exc:
            results.append(StepResult("5. comic+provenance", False, int((time.monotonic() - t0) * 1000), None, str(exc)))

        # 6. Async chapter audio -> poll 202 -> ready -> monotonic spans
        t0 = time.monotonic()
        try:
            ap = client.post(
                f"/v1/documents/{doc_id}/chapters/0/audio",
                json={"mode": "verbatim", "language": "hi", "code_mix": True},
            )
            if ap.status_code != 202:
                raise AssertionError(f"Expected 202, got {ap.status_code}")

            deadline = time.monotonic() + timeout
            audio_job = None
            while time.monotonic() < deadline:
                poll = client.get(
                    f"/v1/documents/{doc_id}/chapters/0/audio",
                    params={"mode": "verbatim", "language": "hi", "code_mix": "true"},
                )
                poll.raise_for_status()
                audio_job = poll.json()
                if audio_job["status"] in {"ready", "failed"}:
                    break
                time.sleep(0.4)
            if not audio_job or audio_job["status"] != "ready" or not audio_job.get("track"):
                raise AssertionError(f"Audio job status={audio_job.get('status') if audio_job else 'none'}")
            track = audio_job["track"]
            fb = bool(track.get("fallback_used", False))
            alignment = track.get("alignment") or []
            if not alignment:
                raise AssertionError("Audio alignment manifest is empty")
            for idx, span in enumerate(alignment):
                if span["end_ms"] <= span["start_ms"]:
                    raise AssertionError(f"Non-positive span at index {idx}")
                if idx > 0 and span["start_ms"] < alignment[idx - 1]["end_ms"]:
                    raise AssertionError(f"Non-monotonic span at index {idx}")
            wav_resp = client.get(track["audio_url"])
            wav_resp.raise_for_status()
            if wav_resp.content[:4] != b"RIFF" or wav_resp.content[8:12] != b"WAVE":
                raise AssertionError("Audio track is not valid RIFF/WAVE")
            if strict_live and fb:
                raise AssertionError(f"Audio provider={track.get('provider')} fallback_used=True")
            audio_provider = str(track.get("provider", ""))
            audio_mock = is_mock_mode or audio_provider.startswith(("mock-", "fallback-"))
            results.append(
                StepResult(
                    "6. audio async+wav",
                    True,
                    int((time.monotonic() - t0) * 1000),
                    fb,
                    f"{len(alignment)} spans, {track['duration_ms']} ms ({audio_provider})",
                    mock=audio_mock,
                )
            )
        except Exception as exc:
            results.append(StepResult("6. audio async+wav", False, int((time.monotonic() - t0) * 1000), None, str(exc)))

        # 7. STT transcribe
        t0 = time.monotonic()
        try:
            wav_bytes = build_speech_wav_bytes()
            tr = client.post(
                f"/v1/documents/{doc_id}/transcribe",
                files={"file": ("smoke.wav", wav_bytes, "audio/wav")},
                data={"language_hint": "hi-en"},
            )
            tr.raise_for_status()
            tr_data = tr.json()
            fb = bool(tr_data.get("fallback_used", False))
            if strict_live and fb:
                raise AssertionError(f"STT provider={tr_data.get('provider')} fallback_used=True")
            tr_provider = str(tr_data.get("provider"))
            tr_mock = is_mock_mode or tr_provider.startswith(("mock-", "offline-"))
            results.append(
                StepResult(
                    "7. transcribe (STT)",
                    True,
                    int((time.monotonic() - t0) * 1000),
                    fb,
                    f"provider={tr_provider}{' (mock)' if tr_mock else ''}",
                    mock=tr_mock,
                )
            )
        except Exception as exc:
            results.append(StepResult("7. transcribe (STT)", False, int((time.monotonic() - t0) * 1000), None, str(exc)))

        # 8. Grounded Ask Akshu Q&A
        t0 = time.monotonic()
        try:
            ask = client.post(
                f"/v1/documents/{doc_id}/ask",
                json={
                    "question": "What do Q, K, and V mean in Attention?",
                    "active_block_id": eq_block_id,
                    "language": "en",
                    "code_mix": False,
                },
            )
            ask.raise_for_status()
            ask_data = ask.json()
            fb = bool(ask_data.get("fallback_used", False))
            cited = ask_data.get("cited_block_ids") or []
            if not ask_data.get("answer_text") or not cited or not set(cited).issubset(set(block_ids)):
                raise AssertionError(f"Invalid Ask Akshu answer/citations: {cited}")
            if strict_live and fb:
                raise AssertionError(f"Ask provider={ask_data.get('provider')} fallback_used=True")
            ask_provider = str(ask_data.get("provider", ""))
            ask_mock = is_mock_mode or ask_provider.startswith(("mock-", "fallback-"))
            results.append(
                StepResult(
                    "8. ask akshu (conv)",
                    True,
                    int((time.monotonic() - t0) * 1000),
                    fb,
                    f"cited={','.join(cited[:3])}{' (mock)' if ask_mock else ''}",
                    mock=ask_mock,
                )
            )
        except Exception as exc:
            results.append(StepResult("8. ask akshu (RAG)", False, int((time.monotonic() - t0) * 1000), None, str(exc)))

    return results


def main() -> int:
    parser = argparse.ArgumentParser(description="Run end-to-end Akshara API smoke checks.")
    parser.add_argument("--base-url", default="http://localhost:8000", help="Running API base URL.")
    parser.add_argument(
        "--strict-live",
        action="store_true",
        help="Fail if sarvam_configured is false, warnings exist, or any step uses fallback_used=True.",
    )
    parser.add_argument("--timeout", type=float, default=90.0, help="Per-request/poll timeout in seconds.")
    args = parser.parse_args()

    results = run_smoke(args.base_url, strict_live=args.strict_live, timeout=args.timeout)
    _print_table(results)

    failed = [r for r in results if not r.passed]
    if failed:
        print(f"\nSmoke suite FAILED: {len(failed)}/{len(results)} step(s) failed.")
        return 1
    mocked = [r for r in results if r.mock]
    if mocked:
        print(
            f"\nSmoke suite ran in MOCK mode ({len(mocked)}/{len(results)} mock/offline steps — "
            "live Sarvam APIs were NOT exercised). Set AKSHARA_PROVIDER_MODE=live and pass --strict-live."
        )
        return 0
    print(f"\nSmoke suite PASSED (LIVE): {len(results)}/{len(results)} steps green.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
