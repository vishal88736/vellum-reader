from __future__ import annotations

import logging
import fcntl
import tempfile
import sqlite3
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from akshara_api.config import Settings, get_settings
from akshara_api.routes import comics_router, documents_router, voice_router
from akshara_api.schemas import HealthResponse
from providers.router import build_provider_registry
from services.comic import (
    ComicGenerationPipeline,
    ComicImageGenerator,
    ComicScriptPlanner,
    get_comic_image_generator,
    get_script_planner,
)
from services.ingest import DocumentIngestionPipeline
from services.ocr import OCRAdapter, get_ocr_adapter
from services.store import DocumentStore
from services.voice import DocumentRetriever, TTSProvider, VoicePipelineService, get_tts_provider

logger = logging.getLogger(__name__)


def create_app(
    settings: Settings | None = None,
    *,
    ocr_adapter: OCRAdapter | None = None,
    comic_planner: ComicScriptPlanner | None = None,
    comic_image_generator: ComicImageGenerator | None = None,
    tts_provider: TTSProvider | None = None,
    retriever: DocumentRetriever | None = None,
) -> FastAPI:
    cfg = settings or get_settings()
    is_live = cfg.akshara_provider_mode == "live"
    registry = build_provider_registry(cfg)

    @asynccontextmanager
    async def lifespan(application: FastAPI):
        # The SQLite demo deployment owns one process and one persistent volume.
        lock_path = cfg.storage_dir / ".api.lock"
        with lock_path.open("a") as process_lock:
            try:
                fcntl.flock(process_lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError as exc:
                raise RuntimeError("This storage directory already has an API process. Use one worker.") from exc
            recovered = application.state.document_store.recover_interrupted_jobs()
            if recovered:
                logger.warning("Marked %s interrupted jobs as retryable failures", recovered)
            for warning in application.state.provider_registry.warnings:
                logger.warning("Provider config warning: %s", warning)
            yield


    application = FastAPI(
        title=cfg.app_name,
        version=cfg.version,
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    # Eagerly initialize app.state so TestClient(app) works both with and without `with`.
    storage_dir = cfg.storage_dir
    application.state.settings = cfg
    application.state.provider_registry = registry
    application.state.document_store = DocumentStore(storage_dir / "akshara.db")
    application.state.ingestion_pipeline = DocumentIngestionPipeline(
        storage_dir,
        ocr_adapter=ocr_adapter or get_ocr_adapter(ocr_provider=registry.ocr, is_live=is_live),
        allow_private_urls=cfg.allow_private_urls,
    )
    application.state.comic_pipeline = ComicGenerationPipeline(
        storage_dir,
        script_planner=comic_planner or get_script_planner(llm_provider=registry.llm, is_live=is_live),
        image_generator=comic_image_generator
        or get_comic_image_generator(image_provider=registry.image, is_live=is_live),
        insight_classifier=registry.llm if hasattr(registry.llm, "classify_key_insight") else None,
        is_live=is_live,
    )
    application.state.voice_pipeline = VoicePipelineService(
        storage_dir,
        tts_provider=tts_provider or get_tts_provider(tts_router=registry.tts_router, is_live=is_live),
        retriever=retriever,
        llm_provider=registry.llm,
        embedding_provider=registry.embeddings,
        pgvector_dsn=cfg.pgvector_dsn,
        is_live=is_live,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origins,
        allow_origin_regex=cfg.cors_origin_regex,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.get("/health", response_model=HealthResponse, tags=["system"])
    async def health() -> HealthResponse:
        return HealthResponse(
            version=cfg.version,
            environment=cfg.env,
        )

    @application.get("/ready", tags=["system"])
    def ready() -> dict[str, str]:
        try:
            application.state.document_store.check_ready()
            with tempfile.TemporaryFile(dir=cfg.storage_dir) as probe:
                probe.write(b"ready")
                probe.flush()
        except (OSError, sqlite3.Error) as exc:
            logger.warning("Storage readiness check failed: %s", type(exc).__name__)
            raise HTTPException(status_code=503, detail="Storage unavailable") from exc
        return {"status": "ready", "storage": "writable"}

    @application.get("/v1/health/providers", tags=["system"])
    async def health_providers() -> dict[str, object]:
        return application.state.provider_registry.health_summary()

    @application.get("/", tags=["system"])
    async def root() -> dict[str, str]:
        return {"service": cfg.app_name, "version": cfg.version, "health": "/health"}

    application.include_router(documents_router)
    application.include_router(comics_router)
    application.include_router(voice_router)

    return application


app = create_app()
