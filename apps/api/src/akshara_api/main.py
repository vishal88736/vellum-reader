from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from akshara_api.config import Settings, get_settings
from akshara_api.routes import comics_router, documents_router, voice_router
from akshara_api.schemas import HealthResponse
from services.comic import ComicGenerationPipeline, ComicImageGenerator, ComicScriptPlanner, get_script_planner
from services.ingest import DocumentIngestionPipeline
from services.ocr import OCRAdapter, get_ocr_adapter
from services.store import DocumentStore
from services.voice import DocumentRetriever, TTSProvider, VoicePipelineService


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

    application = FastAPI(
        title=cfg.app_name,
        version=cfg.version,
        docs_url="/docs",
        redoc_url="/redoc",
    )

    storage_dir = cfg.storage_dir
    application.state.settings = cfg
    application.state.document_store = DocumentStore(storage_dir / "akshara.db")
    application.state.ingestion_pipeline = DocumentIngestionPipeline(
        storage_dir,
        ocr_adapter=ocr_adapter or get_ocr_adapter(cfg.sarvam_api_key),
        allow_private_urls=cfg.allow_private_urls,
    )
    application.state.comic_pipeline = ComicGenerationPipeline(
        storage_dir,
        script_planner=comic_planner or get_script_planner(cfg.sarvam_api_key),
        image_generator=comic_image_generator,
    )
    application.state.voice_pipeline = VoicePipelineService(
        storage_dir,
        tts_provider=tts_provider,
        retriever=retriever,
        sarvam_api_key=cfg.sarvam_api_key,
        pgvector_dsn=cfg.pgvector_dsn,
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

    @application.get("/", tags=["system"])
    async def root() -> dict[str, str]:
        return {"service": cfg.app_name, "version": cfg.version, "health": "/health"}

    application.include_router(documents_router)
    application.include_router(comics_router)
    application.include_router(voice_router)

    return application


app = create_app()
