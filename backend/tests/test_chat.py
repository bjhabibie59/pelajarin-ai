"""Integration tests: contextual AI Tutor chat."""

from tests.helpers import make_pptx


def test_chat_full_roundtrip(client, auth, upload):
    mid = upload().json()["id"]
    hdr = auth["headers"]

    # empty history first
    empty = client.get(f"/api/materials/{mid}/chat", headers=hdr)
    assert empty.status_code == 200
    assert empty.json() == []

    # send one message (no LLM key -> graceful degraded reply, still persisted)
    sent = client.post(
        f"/api/materials/{mid}/chat",
        json={"content": "Jelaskan isi materi ini?"},
        headers=hdr,
    )
    assert sent.status_code == 200
    body = sent.json()
    assert body["role"] == "assistant"
    assert "tidak tersedia" in body["content"]

    history = client.get(f"/api/materials/{mid}/chat", headers=hdr).json()
    assert len(history) == 2  # user + assistant
    assert history[0]["role"] == "user"
    assert history[1]["role"] == "assistant"


def test_chat_validates_empty_input(client, auth, upload):
    mid = upload().json()["id"]
    res = client.post(
        f"/api/materials/{mid}/chat", json={"content": ""}, headers=auth["headers"]
    )
    assert res.status_code == 422


def test_chat_free_quota_10_per_file(client, auth, upload):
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
