"""Integration tests: contextual AI Tutor chat."""

import pytest


@pytest.fixture()
def chat_llm(monkeypatch):
    """Simulate a configured LLM that answers with a fixed string."""
    import app.api.chat as chat_module
    from app.config import settings

    async def _fake_generate(context_text, history, question, api_key, model):
        return f"Jawaban untuk: {question}"

    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(chat_module.ai, "generate_chat", _fake_generate)
    return _fake_generate


def test_chat_full_roundtrip(client, auth, upload, chat_llm):
    mid = upload().json()["id"]
    hdr = auth["headers"]

    # empty history first
    empty = client.get(f"/api/materials/{mid}/chat", headers=hdr)
    assert empty.status_code == 200
    assert empty.json() == []

    sent = client.post(
        f"/api/materials/{mid}/chat",
        json={"content": "Jelaskan isi materi ini?"},
        headers=hdr,
    )
    assert sent.status_code == 200
    body = sent.json()
    assert body["role"] == "assistant"
    assert body["content"] == "Jawaban untuk: Jelaskan isi materi ini?"

    history = client.get(f"/api/materials/{mid}/chat", headers=hdr).json()
    assert len(history) == 2  # user + assistant
    assert history[0]["role"] == "user"
    assert history[1]["role"] == "assistant"


def test_chat_without_llm_key_returns_503_and_keeps_quota(client, auth, upload):
    mid = upload().json()["id"]
    hdr = auth["headers"]

    res = client.post(
        f"/api/materials/{mid}/chat",
        json={"content": "Halo"},
        headers=hdr,
    )
    assert res.status_code == 503
    assert "belum dikonfigurasi" in res.json()["detail"]
    # Nothing persisted: no user message counted against the quota.
    assert client.get(f"/api/materials/{mid}/chat", headers=hdr).json() == []


def test_chat_llm_failure_returns_502_and_does_not_consume_quota(
    client, auth, upload, monkeypatch
):
    import app.api.chat as chat_module
    from app.config import settings

    async def _boom(*args, **kwargs):
        raise RuntimeError("provider down")

    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(chat_module.ai, "generate_chat", _boom)
    mid = upload().json()["id"]
    hdr = auth["headers"]

    res = client.post(
        f"/api/materials/{mid}/chat",
        json={"content": "Halo"},
        headers=hdr,
    )
    assert res.status_code == 502
    assert client.get(f"/api/materials/{mid}/chat", headers=hdr).json() == []


def test_chat_failed_attempt_does_not_use_up_quota(client, auth, upload, monkeypatch):
    """A failed LLM call must not reduce the 10-message free quota."""
    import app.api.chat as chat_module
    from app.config import settings

    async def _boom(*args, **kwargs):
        raise RuntimeError("provider down")

    async def _ok(*args, **kwargs):
        return "ok"

    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(chat_module.ai, "generate_chat", _boom)
    mid = upload().json()["id"]
    hdr = auth["headers"]
    for _ in range(3):
        res = client.post(
            f"/api/materials/{mid}/chat",
            json={"content": "Halo"},
            headers=hdr,
        )
        assert res.status_code == 502

    monkeypatch.setattr(chat_module.ai, "generate_chat", _ok)
    for i in range(10):
        res = client.post(
            f"/api/materials/{mid}/chat",
            json={"content": f"Pertanyaan {i + 1}"},
            headers=hdr,
        )
        assert res.status_code == 200, res.text
    over = client.post(
        f"/api/materials/{mid}/chat",
        json={"content": "Pertanyaan ke-11"},
        headers=hdr,
    )
    assert over.status_code == 403


def test_chat_validates_empty_input(client, auth, upload):
    mid = upload().json()["id"]
    res = client.post(
        f"/api/materials/{mid}/chat", json={"content": ""}, headers=auth["headers"]
    )
    assert res.status_code == 422


def test_chat_free_quota_10_per_file(client, auth, upload, chat_llm):
    mid = upload().json()["id"]
    hdr = auth["headers"]
    # messages 1..10 succeed (user messages counted)
    for i in range(10):
        res = client.post(
            f"/api/materials/{mid}/chat",
            json={"content": f"Pertanyaan {i + 1}"},
            headers=hdr,
        )
        assert res.status_code == 200, res.text
    # 11th user message rejected
    over = client.post(
        f"/api/materials/{mid}/chat",
        json={"content": "Pertanyaan ke-11"},
        headers=hdr,
    )
    assert over.status_code == 403
    assert "Kuota AI Tutor" in over.json()["detail"]
