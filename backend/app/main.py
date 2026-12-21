"""FastAPI application entry point."""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.auth import router as auth_router
from app.api.chat import router as chat_router
from app.api.materials import router as materials_router
from app.config import settings
from app.models.database import init_db

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    # Booleans only: never log the key itself.
    logger.info(
        "Config: env=%s debug=%s llm_provider=%s llm_model=%s llm_key_configured=%s cors=%s",
        settings.environment,
        settings.debug,
        settings.llm_provider,
        settings.llm_model,
        bool(settings.llm_api_key),
        settings.cors_origin_list,
    )
    yield


app = FastAPI(
    title=settings.app_name,
    description="PPT-to-Summary & AI Tutor API",
    version="0.1.0",
    debug=settings.debug,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(auth_router)
app.include_router(materials_router)
app.include_router(chat_router)


@app.get("/", tags=["health"])
async def root() -> dict[str, str]:
    return {"app": settings.app_name, "status": "ok"}


@app.get("/health", tags=["health"])
async def health() -> dict[str, str]:
    return {"status": "healthy"}


@app.get("/api/config", tags=["config"])
async def public_config() -> dict[str, int]:
    """Public, non-sensitive limits the frontend needs for its UI."""
    return {
        "free_tutor_messages": settings.free_tutor_messages,
        "free_daily_uploads": settings.free_daily_uploads,
        "free_max_slides": settings.free_max_slides,
        "max_slides": settings.max_slides,
        "max_upload_mb": settings.max_upload_mb,
    }
