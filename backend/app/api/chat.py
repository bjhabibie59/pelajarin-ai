"""AI Tutor chat routes (contextual Q&A locked to a material's slide text)."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.api.deps import get_current_user
from app.config import settings
from app.core.rate_limit import rate_limit_user
from app.models.database import ChatMessage, Material, User, get_db
from app.schemas.user import ChatMessageRead, ChatRequest
from app.services.ai_generator import AIGenerator

router = APIRouter(prefix="/api/materials", tags=["chat"])
ai = AIGenerator(provider=settings.llm_provider)

_chat_limit = rate_limit_user("chat-send", lambda: settings.chat_rate_limit_per_minute)


@router.get("/{material_id}/chat", response_model=list[ChatMessageRead])
async def list_chat(
    material_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    # Verify ownership
    mat = await db.get(Material, material_id)
    if not mat or mat.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Materi tidak ditemukan")
    result = await db.execute(
        select(ChatMessage)
        .where(ChatMessage.material_id == material_id)
        .order_by(ChatMessage.created_at)
    )
    messages = result.scalars().all()
    return [
        ChatMessageRead(
            id=m.id,
            material_id=m.material_id,
            role=m.role,
            content=m.content,
            created_at=m.created_at,
        )
        for m in messages
    ]


@router.post("/{material_id}/chat", response_model=ChatMessageRead, dependencies=[_chat_limit])
async def send_chat(
    material_id: str,
    data: ChatRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    mat = await db.get(Material, material_id)
    if not mat or mat.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Materi tidak ditemukan")
    if not mat.raw_extracted_text:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Teks materi belum tersedia")
    # Count user messages for this material
    result = await db.execute(
        select(ChatMessage).where(
            ChatMessage.material_id == material_id, ChatMessage.role == "user"
        )
    )
    user_msg_count = len(result.scalars().all())
    max_msgs = settings.free_tutor_messages if user.plan_type == "free" else 99999
    if user_msg_count >= max_msgs:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, f"Kuota AI Tutor tercapai ({max_msgs} pesan/file)."
        )
    api_key = settings.llm_api_key
    if not api_key:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Layanan AI belum dikonfigurasi",
        )
    # Simpan pesan user dulu, lalu panggil LLM. Kalau LLM gagal, rollback
    # semuanya (termasuk pesan user) agar kuota tidak terpakai untuk balasan
    # yang gagal.
    user_msg = ChatMessage(material_id=material_id, role="user", content=data.content)
    db.add(user_msg)
    await db.flush()
    # Build chat history for context
    hist_result = await db.execute(
        select(ChatMessage)
        .where(ChatMessage.material_id == material_id)
        .order_by(ChatMessage.created_at)
    )
    history = [{"role": m.role, "content": m.content} for m in hist_result.scalars().all()]
    try:
        answer = await ai.generate_chat(
            mat.raw_extracted_text, history, data.content, api_key, settings.llm_model
        )
    except Exception:
        await db.rollback()
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY,
            "Gagal membuat balasan AI, coba lagi nanti.",
        )
    # Save assistant message
    asst_msg = ChatMessage(material_id=material_id, role="assistant", content=answer)
    db.add(asst_msg)
    await db.commit()
    await db.refresh(asst_msg)
    return ChatMessageRead(
        id=asst_msg.id,
        material_id=asst_msg.material_id,
        role=asst_msg.role,
        content=asst_msg.content,
        created_at=asst_msg.created_at,
    )
