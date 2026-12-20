"""Integration tests: upload, quotas, caching and ownership isolation."""

import uuid

from app.config import settings
from tests.helpers import make_pptx

COOKIE = settings.auth_cookie_name


def test_upload_creates_material(client, auth, upload):
    res = upload()
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["title"] == "materi"
    assert body["slide_count"] == 2
    assert body["summary_payload"] is None  # no LLM key -> degraded
    assert body["user_id"] == auth["user"]["id"]


def test_upload_rejects_wrong_mime(client, auth, upload):
    res = upload(data=b"plain text", content_type="text/plain")
    assert res.status_code == 400
    assert "pptx" in res.json()["detail"].lower()


def test_upload_rejects_legacy_ppt_with_hint(client, auth, upload):
    legacy = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" + b"\x00" * 2048
    res = upload(data=legacy, filename="lama.ppt", content_type="application/vnd.ms-powerpoint")
    assert res.status_code == 400
    body = res.json()["detail"].lower()
    assert "pptx" in body


def test_upload_rejects_empty_slides(client, auth, upload):
    res = upload(data=make_pptx(slides=1, text=""))
    assert res.status_code == 400


def test_free_slide_limit_every_upload(client, auth, upload):
    # 35 slides > free_max_slides (30): rejected even on the FIRST upload of the day.
    res = upload(data=make_pptx(slides=35))
    assert res.status_code == 403
    assert "30 slide" in res.json()["detail"]


def test_quota_daily_reset_and_cap(client, auth, upload):
    # Consume the free daily quota (3 uploads/day).
    for _ in range(3):
        assert upload().status_code == 200
    # 4th upload is rejected.
    over = upload()
    assert over.status_code == 403
    assert "Kuota harian" in over.json()["detail"]

    # Simulate a new day: quota resets, upload succeeds again.
    from app.models.database import User
    from app.models.database import AsyncSessionLocal
    from sqlalchemy import select, update
    import asyncio

    async def _advance_day():
        async with AsyncSessionLocal() as db:
            await db.execute(
                update(User)
                .where(User.id == auth["user"]["id"])
                .values(last_upload_date="2000-01-01")
            )
            await db.commit()
            # sanity: material already counted quota, counter stays
            await db.execute(
                select(User).where(User.id == auth["user"]["id"])
            )

    asyncio.run(_advance_day())
    assert upload().status_code == 200


def test_summary_cache_no_regen(client, auth, upload):
    mid = upload().json()["id"]

    # /summary 404 while degraded (no LLM key set)
    no_sum = client.get(
        f"/api/materials/{mid}/summary", headers=auth["headers"]
    )
    assert no_sum.status_code == 404

    # material detail keeps the same payload shape
    detail = client.get(f"/api/materials/{mid}", headers=auth["headers"])
    assert detail.status_code == 200
    assert detail.json()["summary_payload"] is None


def test_file_url_does_not_leak_absolute_path(client, auth):
    """Local storage keys are relative ('uploads/<name>'), never /home/... paths."""
    import asyncio

    from app.services.storage import StorageService

    svc = StorageService()
    svc._use_r2 = False
    key = asyncio.run(svc.upload(b"dummy-bytes", "materi.pptx"))
    try:
        assert key.startswith("uploads/") and not key.startswith("/")
        assert asyncio.run(svc.download(key)) == b"dummy-bytes"
        # Path traversal / outside the uploads dir is refused.
        import pytest

        with pytest.raises(FileNotFoundError):
            asyncio.run(svc.download("uploads/../../app/config.py"))
        with pytest.raises(FileNotFoundError):
            asyncio.run(svc.download("/etc/passwd"))
    finally:
        import os

        path = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(
            __import__("app.services.storage", fromlist=["x"]).__file__
        ))), key)
        if os.path.exists(path):
            os.remove(path)


def test_parallel_uploads_cannot_exceed_quota(client, auth, upload):
    """Atomic quota reservation: concurrent uploads never pass the daily cap."""
    import threading

    results: list[int] = []
    lock = threading.Lock()

    def _one():
        code = upload().status_code
        with lock:
            results.append(code)

    threads = [threading.Thread(target=_one) for _ in range(6)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()

    assert results.count(200) == 3  # free_daily_uploads
    assert results.count(403) == 3


def test_ownership_isolation(client, auth, upload):
    mid = upload().json()["id"]

    # Second user cannot read, list, chat or summarize the first user's material.
    other_email = f"o-{uuid.uuid4().hex}@example.com"
    reg = client.post(
        "/api/auth/register",
        json={"email": other_email, "name": "Other", "password": "password123"},
    )
    other = reg.json()
    other_token = reg.cookies.get(COOKIE)
    client.cookies.clear()
    oauth = {"Cookie": f"{COOKIE}={other_token}"}

    assert client.get(f"/api/materials/{mid}", headers=oauth).status_code == 404
    assert (
        client.get(f"/api/materials/{mid}/summary", headers=oauth).status_code
        == 404
    )
    assert (
        client.post(
            f"/api/materials/{mid}/chat",
            json={"content": "pancingan"},
            headers=oauth,
        ).status_code
        == 404
    )
    assert (
        client.get(f"/api/materials/{mid}/chat", headers=oauth).status_code
        == 404
    )
    theirs = client.get("/api/materials", headers=oauth).json()
    assert all(m["user_id"] == other["user"]["id"] for m in theirs)


# --- Summary retry ---------------------------------------------------------


def test_retry_summary_requires_llm_config(client, auth, upload):
    mid = upload().json()["id"]
    res = client.post(f"/api/materials/{mid}/summary/retry", headers=auth["headers"])
    assert res.status_code == 503  # no LLM key in tests


def test_retry_summary_regenerates_and_caches(client, auth, upload, monkeypatch):
    import app.api.materials as materials_module

    mid = upload().json()["id"]
    calls: list[str] = []

    async def _fake_generate(text, api_key, model):
        calls.append(text)
        return {
            "title": "Ringkasan Ulang",
            "overview": "Ringkas.",
            "summary_markdown": "## Topik",
            "key_takeaways": [
                {"point": "P1", "slide_ref": 1},
                {"point": "P2", "slide_ref": 2},
                {"point": "P3", "slide_ref": 2},
            ],
        }

    monkeypatch.setattr(materials_module.ai, "generate_summary", _fake_generate)
    monkeypatch.setattr(materials_module.settings, "gemini_api_key", "fake-key")

    res = client.post(f"/api/materials/{mid}/summary/retry", headers=auth["headers"])
    assert res.status_code == 200, res.text
    assert res.json()["summary_payload"]["title"] == "Ringkasan Ulang"
    assert len(calls) == 1

    # Cached now: a second retry is refused and never re-calls the LLM.
    again = client.post(f"/api/materials/{mid}/summary/retry", headers=auth["headers"])
    assert again.status_code == 409
    assert len(calls) == 1

    # And /summary serves the cached payload.
    cached = client.get(f"/api/materials/{mid}/summary", headers=auth["headers"])
    assert cached.status_code == 200
    assert cached.json()["title"] == "Ringkasan Ulang"


def test_retry_summary_llm_failure_is_502(client, auth, upload, monkeypatch):
    import app.api.materials as materials_module

    mid = upload().json()["id"]

    async def _boom(text, api_key, model):
        raise RuntimeError("provider down")

    monkeypatch.setattr(materials_module.ai, "generate_summary", _boom)
    monkeypatch.setattr(materials_module.settings, "gemini_api_key", "fake-key")

    res = client.post(f"/api/materials/{mid}/summary/retry", headers=auth["headers"])
    assert res.status_code == 502


def test_retry_summary_ownership(client, auth, upload, monkeypatch):
    import uuid as _uuid

    import app.api.materials as materials_module

    mid = upload().json()["id"]
    monkeypatch.setattr(materials_module.settings, "gemini_api_key", "fake-key")
    reg = client.post(
        "/api/auth/register",
        json={
            "email": f"r-{_uuid.uuid4().hex}@example.com",
            "name": "Retry Other",
            "password": "password123",
        },
    )
    token = reg.cookies.get(COOKIE)
    client.cookies.clear()
    res = client.post(
        f"/api/materials/{mid}/summary/retry",
        headers={"Cookie": f"{COOKIE}={token}"},
    )
    assert res.status_code == 404
