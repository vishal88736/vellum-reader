from __future__ import annotations

from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Request, status
from fastapi.responses import FileResponse

from schemas.voice import (
    AskAkshuRequest,
    AskAkshuResponse,
    AudioMode,
    ChapterAudioResponse,
    GenerateAudioRequest,
)
from services.store import DocumentStore
from services.voice import VoicePipelineService

router = APIRouter(prefix="/v1/documents", tags=["voice"])


def _get_store(request: Request) -> DocumentStore:
    return request.app.state.document_store


def _get_voice(request: Request) -> VoicePipelineService:
    return request.app.state.voice_pipeline


@router.post(
    "/{document_id}/chapters/{chapter_index}/audio",
    response_model=ChapterAudioResponse,
)
async def generate_chapter_audio(
    request: Request,
    document_id: str,
    chapter_index: int,
    payload: GenerateAudioRequest,
) -> ChapterAudioResponse:
    if chapter_index < 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="chapter_index must be >= 0.")

    store = _get_store(request)
    doc = store.get_document_summary(document_id)
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    blocks, total = store.get_blocks(document_id, chapter=chapter_index, offset=0, limit=200)
    if total == 0 or not blocks:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No content blocks found for chapter {chapter_index}.",
        )

    result = _get_voice(request).generate_chapter_audio(
        document_id=document_id,
        document_title=doc.title,
        chapter_index=chapter_index,
        blocks=blocks,
        mode=payload.mode,
        language=payload.language,
        code_mix=payload.code_mix,
    )
    return store.save_chapter_audio(result)


@router.get(
    "/{document_id}/chapters/{chapter_index}/audio",
    response_model=ChapterAudioResponse,
)
async def get_chapter_audio(
    request: Request,
    document_id: str,
    chapter_index: int,
    mode: Annotated[AudioMode, Query()] = "verbatim",
    language: Annotated[str, Query(min_length=2, max_length=16)] = "en",
    code_mix: Annotated[bool, Query()] = False,
) -> ChapterAudioResponse:
    store = _get_store(request)
    if store.get_document_summary(document_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    cached = store.get_chapter_audio(
        document_id,
        chapter_index,
        mode=mode,
        language=language,
        code_mix=code_mix,
    )
    if cached is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Chapter audio has not been generated yet.",
        )
    return cached


@router.get("/{document_id}/audio/{filename}")
async def get_audio_file(
    request: Request,
    document_id: str,
    filename: str,
) -> FileResponse:
    safe_name = Path(filename).name
    if safe_name != filename or ".." in filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid audio filename.")

    audio_path = _get_voice(request).resolve_audio_file(document_id, safe_name)
    if audio_path is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Audio file not found.")

    return FileResponse(
        audio_path,
        media_type="audio/wav",
        headers={"Accept-Ranges": "bytes", "Cache-Control": "public, max-age=86400"},
    )


@router.post("/{document_id}/ask", response_model=AskAkshuResponse)
async def ask_akshu(
    request: Request,
    document_id: str,
    payload: AskAkshuRequest,
) -> AskAkshuResponse:
    store = _get_store(request)
    doc = store.get_document_summary(document_id)
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    blocks = store.get_all_document_blocks(document_id)
    if not blocks:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document has no indexed content blocks yet.",
        )

    return _get_voice(request).ask_akshu(
        document_id=document_id,
        document_title=doc.title,
        question=payload.question,
        active_block_id=payload.active_block_id,
        blocks=blocks,
        language=payload.language,
        code_mix=payload.code_mix,
    )
