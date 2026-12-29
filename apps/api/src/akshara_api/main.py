from __future__ import annotations

import asyncio
import logging
import fcntl
import tempfile
import sqlite3
from pathlib import Path
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI, HTTPException, Depends, Request
from services.accounts import Accounts
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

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
from services.simulation import SimulationService
from services.store import DocumentStore
from services.artifacts import build_artifact_store
from services.jobs import configure_jobs
from services.monitoring import configure_monitoring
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
    configure_monitoring(cfg)
    is_live = cfg.akshara_provider_mode == "live"
    private = cfg.accounts_table is not None or cfg.google_client_id is not None
    if private and not (cfg.accounts_table and cfg.google_client_id and cfg.artifact_backend == "s3"
                        and cfg.job_backend == "local"):
        raise ValueError("Accounts require DynamoDB, Google client ID, S3 and local jobs")

    @asynccontextmanager
    async def lifespan(application: FastAPI):
        # The SQLite demo deployment owns one process and one persistent volume.
        lock_path = cfg.storage_dir / ".api.lock"
        with lock_path.open("a") as process_lock:
            try:
                fcntl.flock(process_lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError as exc:
                raise RuntimeError("This storage directory already has an API process. Use one worker.") from exc
            for warning in application.state.provider_registry.warnings:
                logger.warning("Provider config warning: %s", warning)
            if accounts:
                try:
                    yield
                finally:
                    for task in workers.values():
                        task.cancel()
                    await asyncio.gather(*workers.values(), return_exceptions=True)
                return
            application.state.jobs.recover()
            publisher = asyncio.create_task(application.state.jobs.run_pending())
            try:
                yield
            finally:
                publisher.cancel()
                with suppress(asyncio.CancelledError):
                    await publisher

    application = FastAPI(
        title=cfg.app_name,
        version=cfg.version,
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    # Eagerly initialize app.state so TestClient(app) works both with and without `with`.
    def initialize(application, cfg):
        registry = build_provider_registry(cfg)
        storage_dir = cfg.storage_dir
        application.state.settings = cfg
        application.state.provider_registry = registry
        application.state.document_store = DocumentStore(storage_dir / "akshara.db")
        application.state.artifacts = build_artifact_store(cfg)
        application.state.ingestion_pipeline = DocumentIngestionPipeline(
            storage_dir,
            ocr_adapter=ocr_adapter or get_ocr_adapter(ocr_provider=registry.ocr, is_live=is_live),
            allow_private_urls=cfg.allow_private_urls,
        )
        application.state.comic_pipeline = ComicGenerationPipeline(
            storage_dir,
            script_planner=comic_planner or get_script_planner(
                llm_provider=registry.llm, embedding_provider=registry.embeddings, is_live=is_live,
            ),
            doc_ai=registry.ocr if is_live and hasattr(registry.ocr, "parse_document") else None,
            artifact_store=application.state.artifacts,
            image_generator=comic_image_generator
            or get_comic_image_generator(image_provider=registry.image, is_live=is_live),
            insight_classifier=registry.llm if hasattr(registry.llm, "classify_key_insight") else None,
            is_live=is_live,
        )
        application.state.voice_pipeline = VoicePipelineService(
            storage_dir,
            translator=registry.translator,
            tts_provider=tts_provider or get_tts_provider(tts_router=registry.tts_router, is_live=is_live),
            retriever=retriever,
            llm_provider=registry.llm,
            embedding_provider=registry.embeddings,
            pgvector_dsn=cfg.pgvector_dsn,
            is_live=is_live,
        )
        application.state.simulation_service = SimulationService(
            storage_dir,
            api_key=cfg.sarvam_api_key,
            is_live=is_live,
        )
        application.state.jobs = configure_jobs(application)

    initialize(application, cfg)
    accounts = Accounts(application, initialize) if private else None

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
        if accounts:
            try:
                accounts.read("SYSTEM", "READY")
                accounts.s3.head_bucket(Bucket=cfg.s3_bucket)
            except Exception as exc:
                raise HTTPException(503, "Private storage unavailable") from exc
        return {"status": "ready", "storage": "writable"}

    @application.get("/v1/health/infrastructure", tags=["system"])
    def infrastructure() -> dict:
        return {
            "artifacts": cfg.artifact_backend,
            "jobs": cfg.job_backend,
            "monitoring": "sentry" if cfg.sentry_dsn else "disabled",
            "queue": application.state.jobs.status(),
        }

    @application.get("/v1/health/providers", tags=["system"])
    async def health_providers() -> dict[str, object]:
        return application.state.provider_registry.health_summary()

    web_root = cfg.web_dist_dir.resolve() if cfg.web_dist_dir else None
    has_web_app = bool(web_root and (web_root / "index.html").is_file())

    if not has_web_app:
        @application.get("/", tags=["system"])
        async def root() -> dict[str, str]:
            return {"service": cfg.app_name, "version": cfg.version, "health": "/health"}

    workers = {}

    async def bind_services(request: Request):
        if accounts is None:
            request.state.services = application.state
            return
        await asyncio.to_thread(accounts.bind, request)
        jobs = request.state.services.jobs
        if (jobs not in workers or workers[jobs].done()) and jobs.status()["awaiting_dispatch"]:
            workers[jobs] = asyncio.create_task(jobs.run_pending())

    if accounts:
        accounts.install(application)
    for router in (documents_router, comics_router, voice_router):
        application.include_router(router, dependencies=[Depends(bind_services)])

    if has_web_app and web_root is not None:
        _api_prefixes = ("v1/", "api/", "docs", "redoc", "openapi.json", "health", "ready")

        @application.get("/{full_path:path}", include_in_schema=False)
        async def serve_web_app(full_path: str) -> FileResponse:
            clean = full_path.strip("/")
            if clean and (clean in {"v1", "api"} or clean.startswith(_api_prefixes)):
                raise HTTPException(status_code=404, detail="Not found")
            if clean.startswith(("_expo/", "assets/")):
                direct = (web_root / clean).resolve()
                if direct.is_file() and direct.is_relative_to(web_root):
                    return FileResponse(direct, headers={"Cache-Control": "public, max-age=31536000, immutable"})
                raise HTTPException(status_code=404, detail="Not found")

            candidates: list[Path] = []
            if not clean:
                candidates.append(web_root / "index.html")
            else:
                direct = (web_root / clean).resolve()
                if direct.is_relative_to(web_root):
                    candidates.append(direct)
                html_variant = (web_root / f"{clean}.html").resolve()
                if html_variant.is_relative_to(web_root):
                    candidates.append(html_variant)
                if clean.startswith("doc/"):
                    candidates.append(web_root / "doc" / "[id].html")
                candidates.append(web_root / "index.html")

            for candidate in candidates:
                if candidate.is_file() and candidate.resolve().is_relative_to(web_root):
                    is_asset = clean.startswith(("_expo/static/", "assets/"))
                    cache = "public, max-age=31536000, immutable" if is_asset else "no-cache"
                    return FileResponse(candidate, headers={"Cache-Control": cache})

            raise HTTPException(status_code=404, detail="Not found")

    return application


app = create_app()
