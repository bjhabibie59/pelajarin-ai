"""Application settings loaded from environment variables / .env file.

Variable names mirror ``.env.example`` at the backend root.
"""

from functools import lru_cache
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Central application configuration.

    Values are read from environment variables (case-insensitive) and,
    when present, from a local ``.env`` file. See ``.env.example`` for the
    full list of supported keys.
    """

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # --- App ---
    app_name: str = "ai-pelajarin"
    environment: Literal["development", "staging", "production", "test"] = "development"
    debug: bool = True
    frontend_url: str = "http://localhost:3000"
    cors_origins: str = "http://localhost:3000"

    # --- Auth ---
    jwt_secret: str = Field(default="change-me-in-production", repr=False)
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 24 * 7

    # --- Database ---
    database_url: str = "postgresql+asyncpg://user:pass@localhost:5432/pelajarin"

    # --- Storage (S3-compatible / Cloudflare R2) ---
    storage_bucket: str = "pelajarin-uploads"
    storage_endpoint: str | None = None
    storage_access_key: str | None = Field(default=None, repr=False)
    storage_secret_key: str | None = Field(default=None, repr=False)

    # --- LLM providers ---
    llm_provider: Literal["gemini", "openai"] = "gemini"
    gemini_api_key: str | None = Field(default=None, repr=False)
    openai_api_key: str | None = Field(default=None, repr=False)
    llm_model: str = "gemini-2.5-flash"

    # --- Limits / quotas ---
    max_upload_mb: int = 20
    max_slides: int = 50
    free_daily_uploads: int = 3
    free_max_slides: int = 30
    free_tutor_messages: int = 10

    @property
    def llm_api_key(self) -> str:
        """API key matching the configured LLM provider (never mixes providers)."""
        if self.llm_provider == "openai":
            return self.openai_api_key or ""
        return self.gemini_api_key or ""

    @property
    def cors_origin_list(self) -> list[str]:
        """Parse CORS_ORIGINS (comma-separated or JSON array) into a list."""
        raw = self.cors_origins.strip()
        if raw.startswith("["):
            import json

            return json.loads(raw)
        return [origin.strip() for origin in raw.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    """Return a cached Settings instance."""
    return Settings()


settings = get_settings()
