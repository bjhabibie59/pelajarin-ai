"""Application settings loaded from environment variables / .env file.

Variable names mirror ``.env.example`` at the backend root.
"""

from functools import lru_cache
from typing import Literal
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Placeholder shipped in .env.example; never valid in production.
DEFAULT_JWT_SECRET = "change-me-in-production"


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
    debug: bool = False
    frontend_url: str = "http://localhost:3000"
    cors_origins: str = "http://localhost:3000"

    # --- Auth ---
    jwt_secret: str = Field(default=DEFAULT_JWT_SECRET, repr=False)
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 24 * 7
    auth_cookie_name: str = "pelajarin_session"
    # "lax" cukup untuk frontend & backend di site yang sama; pakai "none"
    # (wajib Secure) bila keduanya beda domain.
    cookie_samesite: Literal["lax", "strict", "none"] = "lax"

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
    llm_model: str = "gemini-3.5-flash-lite"

    # --- Limits / quotas ---
    max_upload_mb: int = 20
    max_slides: int = 50
    free_daily_uploads: int = 3
    free_max_slides: int = 30
    free_tutor_messages: int = 10
    login_rate_limit_per_minute: int = 10
    register_rate_limit_per_minute: int = 5
    upload_rate_limit_per_minute: int = 10
    chat_rate_limit_per_minute: int = 20

    @field_validator("database_url")
    @classmethod
    def _normalize_database_url(cls, value: str) -> str:
        """Accept the URLs platforms hand out and make them asyncpg-friendly.

        Railway/Supabase/Neon give ``postgres://`` or ``postgresql://`` URLs,
        and libpq-style ``?sslmode=require`` which asyncpg does not understand
        (it expects ``ssl``). SQLite URLs pass through untouched.
        """
        if value.startswith(("postgres://", "postgresql://")):
            value = "postgresql+asyncpg://" + value.split("://", 1)[1]
        if "sslmode=" in value:
            parts = urlsplit(value)
            query = [
                (k, v) if k != "sslmode" else ("ssl", v)
                for k, v in parse_qsl(parts.query, keep_blank_values=True)
            ]
            value = urlunsplit(parts._replace(query=urlencode(query)))
        return value

    @model_validator(mode="after")
    def _reject_insecure_production_config(self) -> "Settings":
        """Refuse to boot staging/production with unsafe defaults."""
        if self.environment not in ("production", "staging"):
            return self
        if self.jwt_secret == DEFAULT_JWT_SECRET or len(self.jwt_secret) < 32:
            raise ValueError(
                "JWT_SECRET wajib diisi dengan nilai acak minimal 32 karakter "
                "di environment production/staging."
            )
        if self.debug:
            raise ValueError("DEBUG harus false di environment production/staging.")
        return self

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
