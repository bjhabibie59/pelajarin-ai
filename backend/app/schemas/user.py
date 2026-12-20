"""User, auth, material and chat request/response schemas."""

from pydantic import BaseModel, EmailStr, Field

from app.schemas.material import SummaryPayload


class UserBase(BaseModel):
    email: EmailStr
    name: str


class UserCreate(UserBase):
    password: str = Field(..., min_length=8)


class UserRead(UserBase):
    id: str
    plan_type: str = "free"
    daily_upload_count: int = 0
    last_upload_date: str | None = None
    created_at: str


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserRead


class SessionResponse(BaseModel):
    """Login/register response: the JWT travels only in the httpOnly cookie."""

    token_type: str = "cookie"
    user: UserRead


class ChatMessageRead(BaseModel):
    id: str
    material_id: str
    role: str
    content: str
    created_at: str


class MaterialRead(BaseModel):
    id: str
    user_id: str
    title: str
    file_url: str
    slide_count: int
    summary_payload: SummaryPayload | None = None
    created_at: str


class ChatRequest(BaseModel):
    content: str = Field(..., min_length=1, max_length=1000)
