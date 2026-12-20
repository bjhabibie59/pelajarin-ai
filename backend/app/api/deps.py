"""Shared FastAPI dependencies (auth, database session).

Auth reads the JWT from the httpOnly session cookie set at login/register.
The ``Authorization: Bearer`` header is still accepted for API clients and
tests, but the browser frontend never stores the token in JS-accessible
storage.

CSRF: the session cookie is ``SameSite=Lax`` (configured via
``COOKIE_SAMESITE``), which browsers already refuse to send on cross-site
POST/fetch. As defense in depth, cookie-authenticated state-changing
requests are additionally rejected when their ``Origin`` header is not an
allowed CORS origin.
"""

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.config import settings
from app.core.security import decode_token
from app.models.database import User, get_db

# auto_error=False: a missing header is fine when the cookie carries the token.
security = HTTPBearer(auto_error=False)

_SAFE_METHODS = ("GET", "HEAD", "OPTIONS")


async def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
    db: AsyncSession = Depends(get_db),
) -> User:
    cookie_token = request.cookies.get(settings.auth_cookie_name)
    token = cookie_token or (credentials.credentials if credentials else None)
    if not token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Token tidak valid")
    if cookie_token and request.method not in _SAFE_METHODS:
        origin = request.headers.get("origin")
        if origin and origin not in settings.cors_origin_list:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Origin tidak diizinkan")
    payload = decode_token(token)
    if not payload:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Token tidak valid")
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Token tidak valid")
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "User tidak ditemukan")
    return user
