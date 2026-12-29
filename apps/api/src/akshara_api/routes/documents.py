from __future__ import annotations

import hashlib
import logging
import math
import re
import sqlite3
import uuid
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Body, File, Form, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import Response
from starlette.concurrency import run_in_threadpool

from providers.sarvam import TRANSLATE_BCP47, resolve_bcp47
from schemas.document import (
    EDITORIAL_COVER_COLORS,
    BlocksPageResponse,
    ContentBlock,
    DecodeFormulaResponse,
    DocumentListResponse,
    DocumentRecord,
    DocumentStatusResponse,
    PagePreviewBlock,
    PagePreviewResponse,
    SimulateBlockRequest,
    SimulateBlockResponse,
    SourceType,
    TranslateBlockRequest,
    TranslateBlockResponse,
    UploadDocumentResponse,
)
from services.ingest import DocumentIngestionPipeline
from services.simulation import SimulationService
from services.store import DocumentStore
from services.voice import VoicePipelineService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/v1/documents", tags=["documents"])

ALLOWED_IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".tif", ".tiff"}
ALLOWED_UPLOAD_EXTS = {".pdf", ".epub"} | ALLOWED_IMAGE_EXTS


def _pick_cover_color(seed: str) -> str:
    digest = hashlib.sha256(seed.encode("utf-8")).digest()
    return EDITORIAL_COVER_COLORS[digest[0] % len(EDITORIAL_COVER_COLORS)]


def _infer_source_type(filename: str | None, content_type: str | None) -> SourceType:
    ext = Path(filename or "").suffix.lower()
    ctype = (content_type or "").lower()
    if ext == ".pdf" or ctype == "application/pdf":
        return "pdf"
    if ext == ".epub" or ctype == "application/epub+zip":
        return "epub"
    if ext in ALLOWED_IMAGE_EXTS or ctype.startswith("image/"):
        return "scan"
    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Unsupported file type. Upload a PDF, EPUB, or image (PNG/JPG/WebP/TIFF).",
    )


def _get_store(request: Request) -> DocumentStore:
    return request.state.services.document_store


def _get_pipeline(request: Request) -> DocumentIngestionPipeline:
    return request.state.services.ingestion_pipeline


def _run_ingestion_job(
    store: DocumentStore,
    pipeline: DocumentIngestionPipeline,
    document_id: str,
    source_type: SourceType,
    *,
    source_path: Path | None,
    source_url: str | None,
    language_hint: str | None,
) -> None:
    def on_progress(stage, percent) -> None:
        store.update_stage(
            document_id,
            status="parsing",
            stage=stage,
            progress_percent=percent,
        )

    try:
        result = pipeline.ingest(
            document_id,
            source_type,
            source_path=source_path,
            source_url=source_url,
            language_hint=language_hint,
            on_progress=on_progress,
        )
        store.save_ingestion_result(
            document_id,
            title=result.title,
            author=result.author,
            detected_language=result.detected_language,
            total_pages=result.total_pages,
            blocks=result.blocks,
            source_path=result.source_path,
        )
    except Exception as exc:
        store.update_stage(
            document_id,
            status="failed",
            stage="failed",
            progress_percent=0,
            error=str(exc)[:500],
        )


@router.post("/upload", response_model=UploadDocumentResponse, status_code=status.HTTP_202_ACCEPTED)
async def upload_document(
    request: Request,
    background_tasks: BackgroundTasks,
    file: Annotated[UploadFile | None, File()] = None,
    url: Annotated[str | None, Form()] = None,
    title: Annotated[str | None, Form()] = None,
    author: Annotated[str | None, Form()] = None,
    language_hint: Annotated[str | None, Form()] = None,
) -> UploadDocumentResponse:
    if (file is None) == (not url or not url.strip()):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide either a multipart 'file' upload or a 'url' form field.",
        )

    store = _get_store(request)
    pipeline = _get_pipeline(request)
    max_bytes = int(request.state.services.settings.max_upload_mb) * 1024 * 1024
    document_id = f"doc_{uuid.uuid4().hex[:12]}"

    source_path: Path | None = None
    source_url: str | None = None

    if file is not None:
        source_type = _infer_source_type(file.filename, file.content_type)
        ext = Path(file.filename or "").suffix.lower()
        if ext not in ALLOWED_UPLOAD_EXTS:
            ext = ".pdf" if source_type == "pdf" else ".epub" if source_type == "epub" else ".png"

        content = await file.read(max_bytes + 1)
        if not content:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
        if len(content) > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail=f"File exceeds maximum allowed size of {request.state.services.settings.max_upload_mb} MB.",
            )

        source_path = pipeline.document_dir(document_id) / f"source{ext}"
        source_path.write_bytes(content)
        default_title = Path(file.filename or "Untitled").stem or "Untitled"
    else:
        source_type = "url"
        source_url = (url or "").strip()
        if not source_url.startswith(("http://", "https://")):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Only http:// and https:// URLs are supported.",
            )
        default_title = source_url[:120]

    record = DocumentRecord(
        id=document_id,
        title=(title or default_title).strip()[:512] or "Untitled",
        author=(author or "Unknown").strip()[:256] or "Unknown",
        source_type=source_type,
        detected_language=(language_hint or "und").strip().lower().split("-")[0] or "und",
        total_pages=0,
        status="queued",
        cover_color=_pick_cover_color(document_id),
    )
    store.create_document(
        record,
        source_path=str(source_path) if source_path else None,
        source_url=source_url,
        stage="queued",
    )

    await request.state.services.jobs.submit(background_tasks, "ingest", {"document_id": document_id, "language_hint": language_hint})

    return UploadDocumentResponse(
        document_id=document_id,
        status="queued",
        stage="queued",
        document=record,
    )


@router.get("", response_model=DocumentListResponse)
async def list_documents(request: Request) -> DocumentListResponse:
    items = _get_store(request).list_documents()
    return DocumentListResponse(items=items, total=len(items))


@router.delete("/{document_id}", status_code=204)
def delete_document(request: Request, document_id: str) -> Response:
    if not re.fullmatch(r"doc_[a-f0-9]{12}", document_id):
        raise HTTPException(404, "Document not found.")
    state = request.state.services
    jobs = state.jobs
    if not jobs.execution_lock.acquire(blocking=False):
        raise HTTPException(409, "Processing in progress. Retry when it finishes.")
    try:
        with sqlite3.connect(jobs.db) as db:
            if db.execute("SELECT 1 FROM work_items WHERE json_extract(payload, '$.document_id') = ? AND completed = 0", (document_id,)).fetchone():
                raise HTTPException(409, "Wait until this book finishes processing.")
            if not state.document_store.delete_document(document_id):
                raise HTTPException(404, "Document not found.")
            db.execute("DELETE FROM work_items WHERE json_extract(payload, '$.document_id') = ?", (document_id,))
        state.artifacts.forget_document(document_id)
        if hasattr(state, "checkpoint"):
            state.checkpoint()
        return Response(status_code=204)
    finally:
        jobs.execution_lock.release()


@router.get("/{document_id}/status", response_model=DocumentStatusResponse)
async def get_document_status(request: Request, document_id: str) -> DocumentStatusResponse:
    store = _get_store(request)
    store.ensure_sample(document_id)
    doc_status = store.get_status(document_id)
    if doc_status is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    return doc_status


@router.get("/{document_id}/outline")
async def document_outline(request: Request, document_id: str):
    from services.research import overview
    store = _get_store(request)
    store.ensure_sample(document_id)
    if store.get_document_summary(document_id) is None:
        raise HTTPException(404, "Document not found.")
    blocks = store.get_all_document_blocks(document_id)
    labels = {}
    for b in blocks:
        labels.setdefault(b.chapter_index, b.text[:120] if b.type == "heading" else f"Chapter {b.chapter_index+1}")
    return {"research": overview(blocks), "labels": labels}


def _formula_context(store, document_id, target):
    from services.evidence import incomplete_equation
    if target.type == "equation" and incomplete_equation(target.text):
        raise HTTPException(422, "This formula appears incomplete. Check the original page.")
    blocks = [b for b in store.get_all_document_blocks(document_id) if b.chapter_index == target.chapter_index]
    idx = next((i for i,b in enumerate(blocks) if b.block_id == target.block_id), None)
    if idx is None:
        return []
    kinds = {"paragraph", "quote", "heading"}
    return ([b for b in blocks[:idx] if b.type in kinds][-2:] +
            [b for b in blocks[idx+1:] if b.type in kinds][:2])


@router.post("/{document_id}/search", response_model=list[ContentBlock])
def search_document(
    request: Request,
    document_id: str,
    query: Annotated[str, Body(embed=True, min_length=1, max_length=256)],
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[ContentBlock]:
    store = _get_store(request)
    store.ensure_sample(document_id)
    if store.get_document_summary(document_id) is None:
        raise HTTPException(404, "Document not found.")
    return store.search_blocks(document_id, query.strip(), offset, 50) if query.strip() else []


@router.get("/{document_id}/blocks/{block_id}", response_model=ContentBlock)
async def get_source_block(request: Request, document_id: str, block_id: str) -> ContentBlock:
    store = _get_store(request)
    store.ensure_sample(document_id)
    block = store.get_block(document_id, block_id)
    if block is None:
        raise HTTPException(404, "Source passage not found.")
    return block


@router.get("/{document_id}/blocks", response_model=BlocksPageResponse)
async def get_document_blocks(
    request: Request,
    document_id: str,
    chapter: Annotated[int, Query(ge=0)] = 0,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=200)] = 50,
) -> BlocksPageResponse:
    store = _get_store(request)
    store.ensure_sample(document_id)
    if store.get_document_summary(document_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    offset = (page - 1) * page_size
    items, total = store.get_blocks(document_id, chapter=chapter, offset=offset, limit=page_size)
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1

    return BlocksPageResponse(
        document_id=document_id,
        chapter=chapter,
        page=page,
        page_size=page_size,
        total_blocks=total,
        total_pages=total_pages,
        has_next=(offset + len(items)) < total,
        items=items,
    )


def _resolve_render_source_type(source_type_str: str, source_path_str: str) -> SourceType:
    if source_type_str == "url" and source_path_str.endswith(".pdf"):
        return "pdf"
    if source_type_str == "url" and source_path_str.lower().endswith(tuple(ALLOWED_IMAGE_EXTS)):
        return "scan"
    return source_type_str  # type: ignore[return-value]


@router.get("/{document_id}/page/{page_num}", response_model=PagePreviewResponse)
async def get_document_page_preview(
    request: Request,
    document_id: str,
    page_num: int,
) -> PagePreviewResponse:
    if page_num < 1:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="page_num must be >= 1.")

    store = _get_store(request)
    pipeline = _get_pipeline(request)
    source_info = store.get_source_info(document_id)
    if source_info is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    source_path_str, _, source_type_str = source_info
    if not source_path_str:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Original page preview is not available for this document source.",
        )

    source_type = _resolve_render_source_type(source_type_str, source_path_str)

    try:
        _, width, height = pipeline.render_page_preview(
            document_id,
            page_num,
            source_path=await run_in_threadpool(request.state.services.artifacts.restore, Path(source_path_str)),
            source_type=source_type,
        )
    except IndexError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

    page_blocks = store.get_page_blocks(document_id, page_num)
    preview_blocks = [
        PagePreviewBlock(
            block_id=blk.block_id,
            type=blk.type,
            bbox=blk.bbox,
            text_preview=blk.text[:160],
        )
        for blk in page_blocks
        if blk.bbox is not None
    ]

    return PagePreviewResponse(
        document_id=document_id,
        page_number=page_num,
        image_url=f"/v1/documents/{document_id}/page/{page_num}/image",
        width=width,
        height=height,
        blocks=preview_blocks,
    )


@router.get("/{document_id}/page/{page_num}/image")
async def get_document_page_image(
    request: Request,
    document_id: str,
    page_num: int,
) -> Response:
    if page_num < 1:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="page_num must be >= 1.")

    store = _get_store(request)
    pipeline = _get_pipeline(request)
    source_info = store.get_source_info(document_id)
    if source_info is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    source_path_str, _, source_type_str = source_info
    if not source_path_str:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Original page image is not available for this document.",
        )

    source_type = _resolve_render_source_type(source_type_str, source_path_str)
    try:
        webp_path, _, _ = pipeline.render_page_preview(
            document_id,
            page_num,
            source_path=await run_in_threadpool(request.state.services.artifacts.restore, Path(source_path_str)),
            source_type=source_type,
        )
    except (IndexError, FileNotFoundError) as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

    return await run_in_threadpool(
        request.state.services.artifacts.response,
        webp_path,
        media_type="image/webp",
        headers={"Cache-Control": "public, max-age=86400"},
    )


@router.get("/{document_id}/figures/{filename}")
async def get_document_figure(
    request: Request,
    document_id: str,
    filename: str,
) -> Response:
    safe_name = Path(filename).name
    if document_id in {".", ".."} or safe_name != filename or ".." in filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid figure filename.")

    pipeline = _get_pipeline(request)
    fig_path = pipeline.storage_dir / "documents" / document_id / "figures" / safe_name
    if not request.state.services.artifacts.available(fig_path):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Figure not found.")

    return await run_in_threadpool(
        request.state.services.artifacts.response,
        fig_path,
        media_type="image/webp",
        headers={"Cache-Control": "public, max-age=86400"},
    )


_OFFLINE_GLOSSARY: dict[str, dict[str, str]] = {
    "hi": {
        "akshara": "अक्षर (अविनाशी वर्ण/ज्ञान)",
        "reading": "पठन",
        "memory": "स्मृति",
        "attention": "ध्यान",
        "energy": "ऊर्जा",
        "equation": "समीकरण",
        "layout": "विन्यास",
        "clarity": "स्पष्टता",
        "chapter": "अध्याय",
        "light": "प्रकाश",
        "mass": "द्रव्यमान",
    },
    "sa": {
        "akshara": "अक्षरम् (न क्षरति इति)",
        "reading": "पठनम्",
        "memory": "स्मृतिः",
        "attention": "अवधानम्",
        "clarity": "स्पष्टता",
        "chapter": "अध्यायः",
        "energy": "ऊर्जा",
        "light": "प्रकाशः",
    },
    "ta": {
        "akshara": "அக்ஷரம் (அழியாத எழுத்து)",
        "reading": "வாசிப்பு",
        "memory": "நினைவாற்றல்",
        "attention": "கவனம்",
        "clarity": "தெளிவு",
        "energy": "ஆற்றல்",
    },
    "en": {
        "अक्षर": "imperishable syllable / letter",
        "अक्षरः": "that which does not perish (Akshara)",
        "क्षरति": "perishes, fades away",
        "स्मृति": "memory / recollection",
        "ध्यान": "focused attention",
    },
}


@router.post("/{document_id}/translate-block", response_model=TranslateBlockResponse)
async def translate_block(
    request: Request,
    document_id: str,
    payload: TranslateBlockRequest,
) -> TranslateBlockResponse:
    store = _get_store(request)
    store.ensure_sample(document_id)
    doc = store.get_document_summary(document_id)
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    block = store.get_block(document_id, payload.block_id)
    source_text = (payload.selection or payload.text or (block.text if block else "")).strip()
    if not source_text:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Block text not found.")

    detected = doc.detected_language
    raw_src = (payload.source_language or detected or "en").strip()
    if raw_src.lower() == "und":
        raw_src = "en"
    raw_tgt = payload.target_language.strip()
    try:
        src_bcp47 = resolve_bcp47(raw_src, TRANSLATE_BCP47, endpoint="Sarvam Translate")
        tgt_bcp47 = resolve_bcp47(raw_tgt, TRANSLATE_BCP47, endpoint="Sarvam Translate")
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    src_lang = raw_src.lower().split("-")[0]
    tgt_lang = raw_tgt.lower().split("-")[0]
    registry = request.state.services.provider_registry
    is_live = registry.settings.akshara_provider_mode == "live"
    translator = registry.translator
    fallback_used = False
    note: str | None = None

    if translator is not None and src_bcp47 != tgt_bcp47:
        try:
            translated = await translator.translate_text(
                source_text,
                source_language=src_lang,
                target_language=tgt_lang,
            )
            if translated:
                return TranslateBlockResponse(
                    document_id=document_id,
                    block_id=payload.block_id,
                    source_text=source_text,
                    translated_text=translated,
                    source_language=src_lang,
                    target_language=tgt_lang,
                    provider="sarvam-translate",
                    fallback_used=False,
                )
            fallback_used = is_live
            if is_live:
                logger.warning("Sarvam translate returned empty text.")
        except Exception as exc:
            fallback_used = is_live
            note = "Translation unavailable."
            if is_live:
                logger.warning("Sarvam translate failed (%s)", type(exc).__name__)
    elif is_live and src_lang != tgt_lang and translator is None:
        fallback_used = True
        note = "SARVAM_API_KEY is missing in live mode; served offline fallback."
        logger.warning("translate-block requested in live mode without SARVAM_API_KEY.")

    if is_live and fallback_used and src_bcp47 != tgt_bcp47:
        raise HTTPException(502, "Translation unavailable. Please retry.")
    glossary = _OFFLINE_GLOSSARY.get(tgt_lang, {})
    normalized_key = source_text.strip(".,;:!?\"'()[]।").lower()
    if normalized_key in glossary:
        translated = glossary[normalized_key]
    elif src_lang == tgt_lang:
        translated = source_text
    else:
        translated = f"[{tgt_lang.upper()}] {source_text}"

    if note is None and not registry.settings.sarvam_api_key:
        note = "Offline preview — set SARVAM_API_KEY (or AKSHARA_SARVAM_API_KEY) for live Sarvam translation."

    return TranslateBlockResponse(
        document_id=document_id,
        block_id=payload.block_id,
        source_text=source_text,
        translated_text=translated,
        source_language=src_lang,
        target_language=tgt_lang,
        provider="offline-fallback",
        fallback_used=fallback_used,
        note=note,
    )


@router.post("/{document_id}/blocks/{block_id}/decode", response_model=DecodeFormulaResponse)
async def decode_block_formula(
    request: Request,
    document_id: str,
    block_id: str,
) -> DecodeFormulaResponse:
    store = _get_store(request)
    store.ensure_sample(document_id)
    if store.get_document_summary(document_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    target = store.get_block(document_id, block_id)
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Block not found.")

    surrounding = _formula_context(store, document_id, target)

    voice_pipeline: VoicePipelineService = request.state.services.voice_pipeline
    return voice_pipeline.decode_formula(
        document_id=document_id,
        block_id=block_id,
        equation=target.text,
        surrounding_context=surrounding,
    )


@router.post("/{document_id}/blocks/{block_id}/simulate", response_model=SimulateBlockResponse)
async def simulate_block_diagram(
    request: Request,
    document_id: str,
    block_id: str,
    payload: SimulateBlockRequest | None = None,
) -> SimulateBlockResponse:
    req = payload or SimulateBlockRequest()
    try:
        resolve_bcp47(req.language, TRANSLATE_BCP47, endpoint="Simulation")
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    store = _get_store(request)
    store.ensure_sample(document_id)
    if store.get_document_summary(document_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    target = store.get_block(document_id, block_id)
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Block not found.")

    surrounding_text = " ".join(b.text for b in _formula_context(store, document_id, target))

    sim_service: SimulationService = request.state.services.simulation_service
    return await sim_service.generate_simulation(
        document_id=document_id,
        block=target,
        context_text=surrounding_text,
        language=req.language,
    )
