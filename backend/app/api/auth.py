"""Authentication routes: register, login, logout, current user.

The JWT is delivered as an httpOnly session cookie (never in the JSON body),
so frontend JavaScript cannot read or exfiltrate it. The JSON response only
carries the user profile. API clients that prefer header auth can keep using
``Authorization: Bearer <token>`` (the token is returned in ``token`` too,
but the browser frontend ignores it).
"""

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.api.deps import get_current_user
from app.config import settings
from app.core.rate_limit import rate_limit_ip
from app.core.security import create_access_token, hash_password, verify_password
from app.models.database import User, get_db
from app.schemas.user import LoginRequest, SessionResponse, UserCreate, UserRead

router = APIRouter(prefix="/api/auth", tags=["auth"])

_login_limit = rate_limit_ip("auth-login", lambda: settings.login_rate_limit_per_minute)
_register_limit = rate_limit_ip(
    "auth-register", lambda: settings.register_rate_limit_per_minute
)

_COOKIE_MAX_AGE = settings.access_token_expire_minutes * 60


def _user_read(user: User) -> UserRead:
    return UserRead(
        id=user.id,
        email=user.email,
        name=user.name,
        plan_type=user.plan_type,
        daily_upload_count=user.daily_upload_count,
        last_upload_date=user.last_upload_date,
        created_at=user.created_at,
    )


def _set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=settings.auth_cookie_name,
        value=token,
        max_age=_COOKIE_MAX_AGE,
        httponly=True,
        secure=settings.environment in ("production", "staging"),
        samesite=settings.cookie_samesite,
        path="/",
    )


@router.post(
    "/register", response_model=SessionResponse, dependencies=[_register_limit]
)
async def register(
    data: UserCreate, response: Response, db: AsyncSession = Depends(get_db)
):
    result = await db.execute(select(User).where(User.email == data.email))
    if result.scalar_one_or_none():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Email sudah terdaftar")
    user = User(
        email=data.email,
        name=data.name,
        hashed_password=hash_password(data.password),
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    token = create_access_token({"sub": user.id})
    _set_session_cookie(response, token)
    return SessionResponse(user=_user_read(user))


@router.post("/login", response_model=SessionResponse, dependencies=[_login_limit])
async def login(data: LoginRequest, response: Response, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.email == data.email))
    user = result.scalar_one_or_none()
    if not user or not verify_password(data.password, user.hashed_password):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Email atau password salah")
    token = create_access_token({"sub": user.id})
    _set_session_cookie(response, token)
    return SessionResponse(user=_user_read(user))


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(response: Response):
    response.delete_cookie(
        key=settings.auth_cookie_name,
        path="/",
        httponly=True,
        secure=settings.environment in ("production", "staging"),
        samesite=settings.cookie_samesite,
    )


@router.get("/me", response_model=UserRead)
async def me(user: User = Depends(get_current_user)):
    return _user_read(user)
