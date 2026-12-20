"""Integration tests: auth flows, session cookie and token handling."""

import uuid

from app.config import settings

COOKIE = settings.auth_cookie_name


def _register(client, email: str):
    return client.post(
        "/api/auth/register",
        json={"email": email, "name": "Budi", "password": "password123"},
    )


def test_register_login_me(client):
    email = f"u-{uuid.uuid4().hex}@example.com"
    reg = _register(client, email)
    assert reg.status_code == 200
    # Token never appears in the JSON body; only in the httpOnly cookie.
    assert "access_token" not in reg.json()
    assert reg.json()["user"]["plan_type"] == "free"
    set_cookie = reg.headers["set-cookie"].lower()
    assert "httponly" in set_cookie
    assert f"{COOKIE}=" in set_cookie

    # Duplicate email rejected
    dup = _register(client, email)
    assert dup.status_code == 400

    # Login with wrong password rejected
    bad = client.post(
        "/api/auth/login", json={"email": email, "password": "wrongpass"}
    )
    assert bad.status_code == 401

    # Login OK sets the cookie again
    login = client.post(
        "/api/auth/login", json={"email": email, "password": "password123"}
    )
    assert login.status_code == 200
    token = login.cookies.get(COOKIE)
    assert token
    cookie_header = {"Cookie": f"{COOKIE}={token}"}

    # /me with the session cookie
    me = client.get("/api/auth/me", headers=cookie_header)
    assert me.status_code == 200
    assert me.json()["email"] == email

    # /me with garbage token (clear the valid cookie first so it can't win)
    client.cookies.clear()
    bad_me = client.get(
        "/api/auth/me", headers={"Authorization": "Bearer not-a-real-token"}
    )
    assert bad_me.status_code == 401

    # /me without token
    anon = client.get("/api/auth/me")
    assert anon.status_code in (401, 403)


def test_bearer_header_still_supported(client):
    """Non-browser API clients can keep using Authorization: Bearer."""
    email = f"b-{uuid.uuid4().hex}@example.com"
    _register(client, email)
    token = client.cookies.get(COOKIE)
    client.cookies.clear()
    res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200
    assert res.json()["email"] == email


def test_logout_clears_cookie(client):
    email = f"l-{uuid.uuid4().hex}@example.com"
    _register(client, email)
    assert client.cookies.get(COOKIE)
    out = client.post("/api/auth/logout")
    assert out.status_code == 204
    assert not client.cookies.get(COOKIE)


def test_cookie_write_with_foreign_origin_rejected(client, auth):
    """CSRF defense in depth: cookie-auth POST from a foreign Origin is refused."""
    res = client.post(
        "/api/materials/whatever/chat",
        json={"content": "halo"},
        headers={**auth["headers"], "Origin": "https://evil.example"},
    )
    assert res.status_code == 403


def test_password_min_length(client):
    res = client.post(
        "/api/auth/register",
        json={"email": "a@example.com", "name": "A", "password": "short"},
    )
    assert res.status_code == 422
