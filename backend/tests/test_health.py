from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "healthy"}


def test_root() -> None:
    response = client.get("/")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_public_config_exposes_limits_only() -> None:
    response = client.get("/api/config")
    assert response.status_code == 200
    body = response.json()
    assert body["free_tutor_messages"] == 10
    assert set(body) == {
        "free_tutor_messages",
        "free_daily_uploads",
        "free_max_slides",
        "max_slides",
        "max_upload_mb",
    }
