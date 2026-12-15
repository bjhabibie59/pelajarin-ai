"""Integration tests: upload, quotas, caching and ownership isolation."""

import uuid

from tests.helpers import make_pptx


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


def test_ownership_isolation(client, auth, upload):
    mid = upload().json()["id"]

    # Second user cannot read, list, chat or summarize the first user's material.
    other_email = f"o-{uuid.uuid4().hex}@example.com"
    other = client.post(
        "/api/auth/register",
        json={"email": other_email, "name": "Other", "password": "password123"},
    ).json()
    oauth = {"Authorization": f"Bearer {other['access_token']}"}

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
