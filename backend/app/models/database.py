"""Database ORM models, async engine/session and init helpers.

Uses the SQLModel-native base (``class Base(SQLModel)``) instead of a
bare SQLAlchemy ``DeclarativeBase``: with SQLModel >= 0.0.50 on
SQLAlchemy 2.1, mixing ``DeclarativeBase`` with SQLModel ``Field(...)``
raises ``MappedAnnotationError`` because the column typing is interpreted
as Annotated Declarative Table form. The SQLModel base provides both the
``table=True`` class semantics and SQLAlchemy declarative compatibility.
"""

import asyncio
import logging
from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy.exc import OperationalError

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.types import TypeDecorator
from sqlmodel import JSON, Field as SQLField, SQLModel

from app.config import settings


class JSONType(TypeDecorator):
    """JSON yang menjadi JSONB di PostgreSQL (PRD) dan tetap JSON di SQLite (dev/test)."""

    impl = JSON
    cache_ok = True

    def load_dialect_impl(self, dialect):
        if dialect.name == "postgresql":
            from sqlalchemy.dialects.postgresql import JSONB

            return dialect.type_descriptor(JSONB())
        return dialect.type_descriptor(JSON())

engine = create_async_engine(
    settings.database_url,
    echo=settings.debug,
    future=True,
    # Recycle + pre-ping: a pooled connection that died while the Postgres
    # service restarted (common on Railway) is replaced instead of surfacing
    # as a random "connection was closed" crash mid-request.
    pool_pre_ping=True,
    pool_recycle=1800,
)
AsyncSessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


class Base(SQLModel):
    """Declarative base for all ORM models."""


class User(Base, table=True):
    __tablename__ = "users"
    id: str = SQLField(default_factory=lambda: str(uuid4()), primary_key=True)
    email: str = SQLField(unique=True, index=True)
    name: str
    hashed_password: str
    plan_type: str = "free"
    daily_upload_count: int = 0
    last_upload_date: str | None = None
    created_at: str = SQLField(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )


class Material(Base, table=True):
    __tablename__ = "materials"
    id: str = SQLField(default_factory=lambda: str(uuid4()), primary_key=True)
    user_id: str = SQLField(foreign_key="users.id", index=True)
    title: str
    file_url: str
    slide_count: int
    raw_extracted_text: str | None = None
    summary_payload: dict | None = SQLField(default=None, sa_type=JSONType)
    created_at: str = SQLField(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )


class ChatMessage(Base, table=True):
    __tablename__ = "chat_messages"
    id: str = SQLField(default_factory=lambda: str(uuid4()), primary_key=True)
    material_id: str = SQLField(foreign_key="materials.id", index=True)
    role: str  # 'user' | 'assistant'
    content: str
    created_at: str = SQLField(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )


async def get_db() -> AsyncSession:
    async with AsyncSessionLocal() as session:
        yield session


logger = logging.getLogger(__name__)

_INIT_DB_ATTEMPTS = 8
_INIT_DB_DELAY_SECONDS = 2.0


async def init_db():
    """Create tables, retrying while the database is still starting.

    Railway restarts Postgres independently of the API container, so on a
    fresh deploy the DB can refuse connections for a few seconds. Without a
    retry the app would exit and enter a restart loop.
    """
    target = engine.url.render_as_string(hide_password=True)
    logger.info("Menghubungi database: %s", target)
    last_error: Exception | None = None
    for attempt in range(1, _INIT_DB_ATTEMPTS + 1):
        try:
            async with engine.begin() as conn:
                await conn.run_sync(Base.metadata.create_all)
            return
        except (OperationalError, OSError) as e:  # refused / DNS / timeout
            last_error = e
            logger.warning(
                "Database belum siap di %s (percobaan %d/%d), ulangi dalam %.0fs",
                target,
                attempt,
                _INIT_DB_ATTEMPTS,
                _INIT_DB_DELAY_SECONDS,
            )
            await asyncio.sleep(_INIT_DB_DELAY_SECONDS)
    raise RuntimeError(
        f"Database tidak dapat dihubungi di {target} setelah {_INIT_DB_ATTEMPTS} percobaan"
    ) from last_error
