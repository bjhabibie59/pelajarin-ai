"""Integration tests for init_db retry behaviour."""

import asyncio

import pytest
from sqlalchemy.exc import OperationalError

from app.models import database as db


def test_init_db_retries_until_database_is_ready(monkeypatch):
    """A DB that refuses the first attempts must not crash startup."""
    attempts = {"n": 0}
    real_engine = db.engine

    class _FlakyEngine:
        url = real_engine.url

        def begin(self):
            return _FlakyBegin()

    class _FlakyBegin:
        def __init__(self):
            self._real = None

        async def __aenter__(self):
            attempts["n"] += 1
            if attempts["n"] <= 2:
                raise OperationalError(
                    "connect", {}, ConnectionRefusedError(111, "Connection refused")
                )
            self._real = real_engine.begin()
            return await self._real.__aenter__()

        async def __aexit__(self, *exc):
            if self._real is None:
                return False
            return await self._real.__aexit__(*exc)

    monkeypatch.setattr(db, "engine", _FlakyEngine())
    monkeypatch.setattr(db, "_INIT_DB_DELAY_SECONDS", 0.0)

    asyncio.run(db.init_db())

    assert attempts["n"] == 3


def test_init_db_gives_up_with_clear_error(monkeypatch):
    monkeypatch.setattr(db, "_INIT_DB_ATTEMPTS", 2)
    monkeypatch.setattr(db, "_INIT_DB_DELAY_SECONDS", 0.0)

    class _DeadEngine:
        url = db.engine.url

        def begin(self):
            return _DeadBegin()

    class _DeadBegin:
        async def __aenter__(self):
            raise OperationalError(
                "connect", {}, ConnectionRefusedError(111, "Connection refused")
            )

        async def __aexit__(self, *exc):
            return False

    monkeypatch.setattr(db, "engine", _DeadEngine())

    with pytest.raises(RuntimeError, match="Database tidak dapat dihubungi"):
        asyncio.run(db.init_db())
