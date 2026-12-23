"""Shared pytest fixtures.

The environment (DATABASE_URL, no LLM keys) must be configured *before*
importing the app: ``app.config`` and the SQLAlchemy engine read it at
import time.
"""

import os
import tempfile
import uuid

import pytest

_TEST_DB = os.path.join(
    tempfile.mkdtemp(prefix="edu-habibie-test-"), f"test-{uuid.uuid4().hex}.db"
)
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{_TEST_DB}"
os.environ["DEBUG"] = "false"
os.environ["JWT_SECRET"] = "test-secret"
# Env vars win over backend/.env in pydantic-settings; empty values make the
# LLM client disabled even when a developer has a real key in .env.
for _key in ("GEMINI_API_KEY", "OPENAI_API_KEY"):
    os.environ[_key] = ""

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

PPTX_MIME = (
    "application/vnd.openxmlformats-officedocument.presentationml.presentation"
)
PPT_MIME = "application/vnd.ms-powerpoint"


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c
    if os.path.exists(_TEST_DB):
        os.remove(_TEST_DB)


@pytest.fixture(autouse=True)
def _reset_rate_limiter():
    """Keep in-process rate-limit counters from leaking between tests."""
    from app.core.rate_limit import limiter

    limiter.reset()
    yield
    limiter.reset()


@pytest.fixture()
def auth(client):
    """Register a fresh user and return its session cookie header + profile.

    The client's cookie jar is cleared afterwards so tests never inherit a
    session from a previous registration.
    """
    from app.config import settings

    email = f"user-{uuid.uuid4().hex}@example.com"
    res = client.post(
        "/api/auth/register",
        json={"email": email, "name": "Test User", "password": "password123"},
    )
    assert res.status_code == 200, res.text
    data = res.json()
    token = res.cookies.get(settings.auth_cookie_name)
    assert token, "register harus mengirim cookie sesi httpOnly"
    client.cookies.clear()
    return {
        "headers": {"Cookie": f"{settings.auth_cookie_name}={token}"},
        "token": token,
        "user": data["user"],
    }


@pytest.fixture()
def upload(client, auth, monkeypatch):
    """Upload helper; storage is stubbed so tests never touch the filesystem."""
    import app.api.materials as materials_module

    async def _fake_upload(file_data: bytes, filename: str) -> str:
        return f"mem://{filename}"

    monkeypatch.setattr(materials_module.storage, "upload", _fake_upload)

    def _upload(
        data: bytes | None = None,
        filename: str = "materi.pptx",
        content_type: str = PPTX_MIME,
    ):
        from tests.helpers import make_pptx

        payload = data if data is not None else make_pptx()
        return client.post(
            "/api/materials",
            files={"file": (filename, payload, content_type)},
            headers=auth["headers"],
        )

    return _upload
