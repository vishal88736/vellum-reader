from __future__ import annotations

import logging
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, File, Form, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import Response
from starlette.concurrency import run_in_threadpool

from providers.sarvam import SarvamProvider, TTS_BCP47, resolve_bcp47
from schemas.voice import (
    AskAkshuRequest,
    AskAkshuResponse,
    AudioJobStatus,
    AudioMode,
    ChapterAudioJobResponse,
    GenerateAudioRequest,
    TranscribeAudioResponse,
)
from services.store import DocumentStore
from services.voice import VoicePipelineService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/v1/documents", tags=["voice"])

ALLOWED_AUDIO_EXTS: dict[str, str] = {
    ".webm": "audio/webm",
    ".wav": "audio/wav",
    ".m4a": "audio/mp4",
    ".mp3": "audio/mpeg",
}
ALLOWED_AUDIO_MIME_PREFIXES: tuple[str, ...] = (
    "audio/webm",
    "audio/wav",
    "audio/x-wav",
    "audio/wave",
    "audio/mp4",
    "audio/m4a",
    "audio/x-m4a",
    "audio/mpeg",
    "audio/mp3",
)


def _get_store(request: Request) -> DocumentStore:
    return request.state.services.document_store


def _get_voice(request: Request) -> VoicePipelineService:
    return request.state.services.voice_pipeline


def _run_audio_job(
    store: DocumentStore,
    voice: VoicePipelineService,
    *,
    document_id: str,
    document_title: str,
    chapter_index: int,
    blocks: list,
    mode: AudioMode,
    language: str,
    code_mix: bool,
) -> None:
    def on_progress(job_status: AudioJobStatus, pct: int) -> None:
        if job_status == "ready":
            return  # Persisted with full track payload below.
        store.upsert_audio_job(
            document_id,
            chapter_index,
            mode=mode,
            language=language,
            code_mix=code_mix,
            status=job_status,
            progress=pct,
        )

    try:
        doc = store.get_document_summary(document_id)
        track = voice.generate_chapter_audio(
            source_language=doc.detected_language if doc else "en",
            document_id=document_id,
            document_title=document_title,
            chapter_index=chapter_index,
            blocks=blocks,
            mode=mode,
            language=language,
            code_mix=code_mix,
            on_progress=on_progress,
        )
        store.upsert_audio_job(
            document_id,
            chapter_index,
            mode=mode,
            language=language,
            code_mix=code_mix,
            status="ready",
            progress=100,
            track=track,
        )
    except Exception as exc:
        logger.warning(
            "Chapter audio generation failed (doc=%s ch=%d mode=%s): %s",
            document_id,
            chapter_index,
            mode,
            exc,
        )
        store.upsert_audio_job(
            document_id,
            chapter_index,
            mode=mode,
            language=language,
            code_mix=code_mix,
            status="failed",
            progress=0,
            error=str(exc)[:500],
        )


@router.post(
    "/{document_id}/chapters/{chapter_index}/audio",
    response_model=ChapterAudioJobResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
async def generate_chapter_audio(
    request: Request,
    background_tasks: BackgroundTasks,
    document_id: str,
    chapter_index: int,
    payload: GenerateAudioRequest,
) -> ChapterAudioJobResponse:
    if chapter_index < 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="chapter_index must be >= 0.")

    store = _get_store(request)
    store.ensure_sample(document_id)
    doc = store.get_document_summary(document_id)
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    blocks = [block for block in store.get_all_document_blocks(document_id) if block.chapter_index == chapter_index]
    total = len(blocks)
    if total == 0 or not blocks:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No content blocks found for chapter {chapter_index}.",
        )

    lang_key = (
        "hi-en"
        if payload.code_mix and payload.language.strip().lower().split("-")[0] in {"hi", "en"}
        else payload.language
    )
    selected_tts = request.state.services.provider_registry.tts_router.select_provider(lang_key)
    if isinstance(selected_tts, SarvamProvider):
        try:
            resolve_bcp47(lang_key, TTS_BCP47, endpoint="Sarvam Bulbul v4 Flash TTS")
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    # Only reuse localized tracks. Older URLs may contain source-language speech.
    existing = store.get_audio_job(
        document_id, chapter_index, mode=payload.mode,
        language=payload.language, code_mix=payload.code_mix,
    )
    if existing and existing.status == "ready" and existing.track:
        track = existing.track
        path = _get_voice(request).storage_dir / "documents" / document_id / "audio" / Path(track.audio_url).name
        if (not track.fallback_used and track.provider != "fallback-synth"
                and (payload.mode != "podcast" or request.state.services.settings.akshara_provider_mode != "live" or path.name.endswith("_explain2_localized.wav"))
                and path.name.endswith("_localized.wav") and request.state.services.artifacts.available(path)):
            return existing

    job, started = store.start_audio_job(
        document_id,
        chapter_index,
        mode=payload.mode,
        language=payload.language,
        code_mix=payload.code_mix,
        progress=0,
    )
    if not started:
        return job

    await request.state.services.jobs.submit(background_tasks, "audio", {"document_id": document_id, "chapter_index": chapter_index, "mode": payload.mode, "language": payload.language, "code_mix": payload.code_mix})
    return job


@router.get(
    "/{document_id}/chapters/{chapter_index}/audio",
    response_model=ChapterAudioJobResponse,
)
async def get_chapter_audio(
    request: Request,
    document_id: str,
    chapter_index: int,
    mode: Annotated[AudioMode, Query()] = "verbatim",
    language: Annotated[str, Query(min_length=2, max_length=16)] = "en",
    code_mix: Annotated[bool, Query()] = False,
) -> ChapterAudioJobResponse:
    store = _get_store(request)
    store.ensure_sample(document_id)
    if store.get_document_summary(document_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    job = store.get_audio_job(
        document_id,
        chapter_index,
        mode=mode,
        language=language,
        code_mix=code_mix,
    )
    if job is not None:
        return job

    # Backwards compatibility for pre-existing cached chapter_audio rows.
    cached = store.get_chapter_audio(
        document_id,
        chapter_index,
        mode=mode,
        language=language,
        code_mix=code_mix,
    )
    if cached is not None:
        return ChapterAudioJobResponse(
            document_id=cached.document_id,
            chapter_index=cached.chapter_index,
            mode=cached.mode,
            language=cached.language,
            code_mix=cached.code_mix,
            status="ready",
            progress=100,
            track=cached,
            updated_at=cached.updated_at,
        )

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="Chapter audio has not been generated yet.",
    )


@router.get("/{document_id}/audio/{filename}")
async def get_audio_file(
    request: Request,
    document_id: str,
    filename: str,
) -> Response:
    safe_name = Path(filename).name
    if document_id in {".", ".."} or safe_name != filename or ".." in filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid audio filename.")

    audio_path = _get_voice(request).storage_dir / "documents" / document_id / "audio" / safe_name
    if not request.state.services.artifacts.available(audio_path):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Audio file not found.")

    return await run_in_threadpool(
        request.state.services.artifacts.response,
        audio_path,
        media_type="audio/wav",
        headers={"Accept-Ranges": "bytes", "Cache-Control": "public, max-age=86400"},
    )


@router.post("/{document_id}/transcribe", response_model=TranscribeAudioResponse)
async def transcribe_audio(
    request: Request,
    document_id: str,
    file: Annotated[UploadFile, File()],
    language_hint: Annotated[str | None, Form()] = None,
) -> TranscribeAudioResponse:
    store = _get_store(request)
    store.ensure_sample(document_id)
    if store.get_document_summary(document_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    ext = Path(file.filename or "").suffix.lower()
    raw_ctype = (file.content_type or "").split(";")[0].strip().lower()
    ext_valid = ext in ALLOWED_AUDIO_EXTS
    mime_valid = any(raw_ctype.startswith(prefix) for prefix in ALLOWED_AUDIO_MIME_PREFIXES)
    if not ext_valid and not mime_valid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported audio format. Upload webm, wav, m4a, or mp3.",
        )

    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded audio file is empty.")

    safe_filename = Path(file.filename or f"clip{ext or '.wav'}").name
    resolved_ctype = ALLOWED_AUDIO_EXTS.get(ext, raw_ctype or "audio/wav")

    registry = request.state.services.provider_registry
    is_live = registry.settings.akshara_provider_mode == "live"
    stt_router = registry.stt_router
    selected = stt_router.select_provider(language_hint)
    lang_code = (language_hint or "en").strip() or "en"

    try:
        if isinstance(selected, SarvamProvider):
            transcript = await selected.transcribe(
                audio_bytes,
                language_hint=language_hint,
                filename=safe_filename,
                content_type=resolved_ctype,
            )
        else:
            transcript = await selected.transcribe(audio_bytes, language_hint=language_hint)
        fallback_used = is_live and selected.provider_name.startswith("mock-")
        if fallback_used:
            logger.warning(
                "Transcription requested in live mode without key for language='%s'; used %s.",
                lang_code,
                selected.provider_name,
            )
        return TranscribeAudioResponse(
            transcript=transcript,
            language_code=lang_code,
            provider=selected.provider_name,
            fallback_used=fallback_used,
        )
    except Exception as exc:
        logger.warning(
            "STT provider '%s' failed for language='%s' (%s); returning empty fallback.",
            selected.provider_name,
            lang_code,
            exc,
        )
        return TranscribeAudioResponse(
            transcript="",
            language_code=lang_code,
            provider="offline-fallback",
            fallback_used=True,
        )


@router.post("/{document_id}/ask", response_model=AskAkshuResponse)
async def ask_akshu(
    request: Request,
    document_id: str,
    payload: AskAkshuRequest,
) -> AskAkshuResponse:
    store = _get_store(request)
    store.ensure_sample(document_id)
    doc = store.get_document_summary(document_id)
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    blocks = store.get_all_document_blocks(document_id)
    if not blocks:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document has no indexed content blocks yet.",
        )

    return await run_in_threadpool(_get_voice(request).ask_akshu,
        document_id=document_id,
        document_title=doc.title,
        question=payload.question,
        active_block_id=payload.active_block_id,
        blocks=blocks,
        language=payload.language,
        code_mix=payload.code_mix,
    )
