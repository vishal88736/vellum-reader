from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, HTTPException, Request, status
from fastapi.responses import Response
from starlette.concurrency import run_in_threadpool

from schemas.comic import ComicJobResponse, ComicStyle, GenerateComicRequest
from schemas.document import ContentBlock
from services.comic import ComicGenerationPipeline
from services.store import DocumentStore

router = APIRouter(prefix="/v1/documents", tags=["comics"])


def _get_store(request: Request) -> DocumentStore:
    return request.state.services.document_store


def _get_comic_pipeline(request: Request) -> ComicGenerationPipeline:
    return request.state.services.comic_pipeline


def _run_comic_job(
    store: DocumentStore,
    pipeline: ComicGenerationPipeline,
    *,
    document_id: str,
    document_title: str,
    chapter_index: int,
    blocks: list[ContentBlock],
    style: ComicStyle,
    target_language: str,
    max_panels: int | None,
) -> None:
    def on_progress(job_status, rendered, total, pct) -> None:
        if job_status == "ready":
            return  # Commit the final status and chapter together below.
        store.upsert_comic_job(
            document_id,
            chapter_index,
            status=job_status,
            style=style,
            target_language=target_language,
            total_panels=total,
            rendered_panels=rendered,
            progress_percent=pct,
        )

    try:
        doc = store.get_document_summary(document_id)
        from services.research import overview
        all_blocks = store.get_all_document_blocks(document_id)
        figures = [b for b in (all_blocks if chapter_index == 0 else blocks) if b.type == "figure"]
        chapter = pipeline.generate_chapter(
            paper_figures=figures if overview(all_blocks) else None,
            source_language=doc.detected_language if doc else None,
            document_id=document_id,
            document_title=document_title,
            chapter_index=chapter_index,
            blocks=blocks,
            style=style,
            target_language=target_language,
            max_panels=max_panels,
            on_progress=on_progress,
        )
        store.upsert_comic_job(
            document_id,
            chapter_index,
            status="ready",
            style=style,
            target_language=target_language,
            total_panels=len(chapter.panels),
            rendered_panels=len(chapter.panels),
            progress_percent=100,
            comic=chapter,
        )
    except Exception as exc:
        store.upsert_comic_job(
            document_id,
            chapter_index,
            status="failed",
            style=style,
            target_language=target_language,
            progress_percent=0,
            error=str(exc)[:500],
        )


@router.post(
    "/{document_id}/chapters/{chapter_index}/comic",
    response_model=ComicJobResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
async def generate_comic_chapter(
    request: Request,
    background_tasks: BackgroundTasks,
    document_id: str,
    chapter_index: int,
    payload: GenerateComicRequest,
) -> ComicJobResponse:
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

    job, started = store.start_comic_job(
        document_id,
        chapter_index,
        style=payload.style,
        target_language=payload.target_language,
        total_panels=0,
        rendered_panels=0,
        progress_percent=5,
    )

    if not started:
        if job.style != payload.style or job.target_language != payload.target_language:
            raise HTTPException(status_code=409, detail="Another comic style or language is being generated. Wait for it to finish.")
        return job

    await request.state.services.jobs.submit(background_tasks, "comic", {"document_id": document_id, "chapter_index": chapter_index, "style": payload.style, "target_language": payload.target_language, "max_panels": payload.max_panels})
    return job


@router.get(
    "/{document_id}/chapters/{chapter_index}/comic",
    response_model=ComicJobResponse,
)
async def get_comic_chapter(
    request: Request,
    document_id: str,
    chapter_index: int,
) -> ComicJobResponse:
    store = _get_store(request)
    store.ensure_sample(document_id)
    if store.get_document_summary(document_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    job = store.get_comic_job(document_id, chapter_index)
    if job is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Comic chapter has not been generated yet.",
        )
    return job


@router.get("/{document_id}/chapters/{chapter_index}/comic/panels/{filename}")
async def get_comic_panel_image(
    request: Request,
    document_id: str,
    chapter_index: int,
    filename: str,
) -> Response:
    safe_name = Path(filename).name
    if document_id in {".", ".."} or safe_name != filename or ".." in filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid panel filename.")

    panel_path = _get_comic_pipeline(request).find_panel_file(document_id, chapter_index, safe_name)
    panel_path = panel_path or request.state.services.artifacts.find_panel(
        document_id, chapter_index, safe_name
    )
    if panel_path is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Panel image not found.")

    return await run_in_threadpool(
        request.state.services.artifacts.response,
        panel_path,
        media_type="image/webp",
        headers={"Cache-Control": "public, max-age=86400"},
    )
