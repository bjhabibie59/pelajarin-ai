"""Integration tests: auth flows and token handling."""

import uuid


def test_register_login_me(client):
    email = f"u-{uuid.uuid4().hex}@example.com"
    reg = client.post(
        "/api/auth/register",
        json={"email": email, "name": "Budi", "password": "password123"},
    )
    assert reg.status_code == 200
    token = reg.json()["access_token"]
    assert reg.json()["user"]["plan_type"] == "free"

    # Duplicate email rejected
    dup = client.post(
        "/api/auth/register",
        json={"email": email, "name": "Budi", "password": "password123"},
    )
    assert dup.status_code == 400

    # Login with wrong password rejected
    bad = client.post(
        "/api/auth/login", json={"email": email, "password": "wrongpass"}
    )
    assert bad.status_code == 401

    # Login OK
    login = client.post(
        "/api/auth/login", json={"email": email, "password": "password123"}
    )
    assert login.status_code == 200
    token = login.json()["access_token"]

    # /me with valid token
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == email

    # /me with garbage token
    bad_me = client.get(
        "/api/auth/me", headers={"Authorization": "Bearer not-a-real-token"}
    )
    assert bad_me.status_code == 401

    # /me without token
    anon = client.get("/api/auth/me")
    assert anon.status_code in (401, 403)


def test_password_min_length(client):
    res = client.post(
        "/api/auth/register",
        json={"email": "a@example.com", "name": "A", "password": "short"},
    )
    assert res.status_code == 422
