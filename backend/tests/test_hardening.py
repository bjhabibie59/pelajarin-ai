"""Tests for production config guards and in-process rate limiting."""

import uuid

import pytest
from pydantic import ValidationError

from app.config import DEFAULT_JWT_SECRET, Settings
from app.core.rate_limit import SlidingWindowLimiter


# --- Config guard ---------------------------------------------------------


def test_production_rejects_default_jwt_secret():
    with pytest.raises(ValidationError, match="JWT_SECRET"):
        Settings(environment="production", jwt_secret=DEFAULT_JWT_SECRET)


def test_production_rejects_short_jwt_secret():
    with pytest.raises(ValidationError, match="JWT_SECRET"):
        Settings(environment="production", jwt_secret="terlalu-pendek")


def test_production_rejects_debug():
    with pytest.raises(ValidationError, match="DEBUG"):
        Settings(environment="production", jwt_secret="x" * 40, debug=True)


def test_production_accepts_safe_config():
    cfg = Settings(environment="production", jwt_secret="x" * 40, debug=False)
    assert cfg.jwt_secret == "x" * 40


def test_development_still_boots_with_defaults(monkeypatch):
    # Local dev must keep working without a .env file.
    for var in ("JWT_SECRET", "ENVIRONMENT", "DEBUG"):
        monkeypatch.delenv(var, raising=False)
    cfg = Settings()
    assert cfg.jwt_secret == DEFAULT_JWT_SECRET
    assert cfg.environment == "development"
    assert cfg.debug is False


# --- Limiter unit tests ---------------------------------------------------


def test_sliding_window_allows_up_to_limit_then_blocks():
    lim = SlidingWindowLimiter()
    assert all(lim.check("k", limit=3) is None for _ in range(3))
    retry_after = lim.check("k", limit=3)
    assert retry_after is not None and 0 < retry_after <= 60


def test_sliding_window_is_per_key():
    lim = SlidingWindowLimiter()
    for _ in range(3):
        lim.check("a", limit=3)
    assert lim.check("a", limit=3) is not None
    assert lim.check("b", limit=3) is None


def test_sliding_window_reset():
    lim = SlidingWindowLimiter()
    for _ in range(3):
        lim.check("k", limit=3)
    lim.reset("k")
    assert lim.check("k", limit=3) is None


# --- Integration: login rate limit ---------------------------------------


def test_login_rate_limited(client, monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "login_rate_limit_per_minute", 3)
    payload = {"email": f"rl-{uuid.uuid4().hex}@example.com", "password": "password123"}
    for _ in range(3):
        res = client.post("/api/auth/login", json=payload)
        assert res.status_code == 401  # unknown user, but counted
    blocked = client.post("/api/auth/login", json=payload)
    assert blocked.status_code == 429
    assert "Retry-After" in blocked.headers


def test_register_rate_limited(client, monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "register_rate_limit_per_minute", 2)
    for i in range(2):
        res = client.post(
            "/api/auth/register",
            json={
                "email": f"reg-{uuid.uuid4().hex}@example.com",
                "name": "Budi",
                "password": "password123",
            },
        )
        assert res.status_code == 200, res.text
        client.cookies.clear()
    blocked = client.post(
        "/api/auth/register",
        json={
            "email": f"reg-{uuid.uuid4().hex}@example.com",
            "name": "Budi",
            "password": "password123",
        },
    )
    assert blocked.status_code == 429
    assert "Retry-After" in blocked.headers


def test_chat_rate_limited(client, auth, upload, monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(settings, "chat_rate_limit_per_minute", 2)
    import app.api.chat as chat_module

    async def _ok(*args, **kwargs):
        return "ok"

    monkeypatch.setattr(chat_module.ai, "generate_chat", _ok)
    mid = upload().json()["id"]
    hdr = auth["headers"]
    for i in range(2):
        res = client.post(
            f"/api/materials/{mid}/chat", json={"content": f"q{i}"}, headers=hdr
        )
        assert res.status_code == 200, res.text
    blocked = client.post(
        f"/api/materials/{mid}/chat", json={"content": "q-over"}, headers=hdr
    )
    assert blocked.status_code == 429
