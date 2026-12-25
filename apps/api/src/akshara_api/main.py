from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from akshara_api.config import Settings, get_settings
from akshara_api.schemas import HealthResponse


def create_app(settings: Settings | None = None) -> FastAPI:
    cfg = settings or get_settings()

    application = FastAPI(
        title=cfg.app_name,
        version=cfg.version,
        docs_url="/docs",
        redoc_url="/redoc",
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

    return application


app = create_app()
