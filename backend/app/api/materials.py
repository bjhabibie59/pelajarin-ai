"""Material routes: upload + parse + summarize, list, detail, cached summary.

Implements the PRD quotas and the SKILL.md extraction contract:
* Free tier: 3 uploads/day, max 30 slides/file, 10 AI Tutor messages/file.
* Pro tier: unlimited uploads, max 50 slides/file.
* The summary is generated once at upload and cached in ``summary_payload``
  (JSONB) so re-opening a material never re-calls the LLM (PRD US-3.2).
"""

import io
import logging
from datetime import date

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy import case, or_, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import col, select

from app.api.deps import get_current_user
from app.config import settings
from app.core.rate_limit import rate_limit_user
from app.models.database import Material, User, get_db
from app.schemas.material import SummaryPayload
from app.schemas.user import MaterialRead
from app.services.ai_generator import AIGenerator
from app.services.ppt_parser import (
    EmptySlideContentError,
    PPTParserError,
    count_slides,
    extract_text,
)
from app.services.storage import StorageService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/materials", tags=["materials"])
storage = StorageService()
ai = AIGenerator(provider=settings.llm_provider)

_upload_limit = rate_limit_user("materials-upload", lambda: settings.upload_rate_limit_per_minute)

PPTX_MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation"
PPT_MIME = "application/vnd.ms-powerpoint"


def _material_read(m: Material) -> MaterialRead:
    return MaterialRead(
        id=m.id,
        user_id=m.user_id,
        title=m.title,
        file_url=m.file_url,
        slide_count=m.slide_count,
        summary_payload=SummaryPayload(**m.summary_payload) if m.summary_payload else None,
        created_at=m.created_at,
    )


def _check_quota(user: User, slide_count: int):
    max_slides = settings.free_max_slides if user.plan_type == "free" else settings.max_slides
    if slide_count > max_slides:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, f"Maksimum {max_slides} slide untuk tier kamu."
        )
    today = date.today().isoformat()
    if user.last_upload_date != today:
        return  # quota resets on a new day
    max_uploads = settings.free_daily_uploads if user.plan_type == "free" else 9999
    if user.daily_upload_count >= max_uploads:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, f"Kuota harian tercapai ({max_uploads} file/hari)."
        )


@router.post("", response_model=MaterialRead, dependencies=[_upload_limit])
async def upload_material(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    # Validate MIME type
    if file.content_type not in (PPTX_MIME, PPT_MIME):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Format harus .pptx atau .ppt")
    data = await file.read()
    if len(data) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            f"File terlalu besar (maks {settings.max_upload_mb} MB)",
        )
    # Count slides
    slides = count_slides(io.BytesIO(data))
    if slides > settings.max_slides:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, f"Maksimum {settings.max_slides} slide"
        )
    # Quota check
    _check_quota(user, slides)
    # Extract text
    try:
        extracted = extract_text(io.BytesIO(data))
    except EmptySlideContentError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(e))
    except PPTParserError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(e))
    # Reserve quota atomically FIRST so parallel uploads cannot exceed the limit;
    # rolled back together with the material if anything below fails.
    today = date.today().isoformat()
    max_uploads = settings.free_daily_uploads if user.plan_type == "free" else 9999
    last_date = col(User.last_upload_date)
    count = col(User.daily_upload_count)
    consumed = await db.execute(
        update(User)
        .where(
            User.id == user.id,
            or_(last_date != today, last_date.is_(None), count < max_uploads),
        )
        .values(
            daily_upload_count=case((last_date == today, count + 1), else_=1),
            last_upload_date=today,
        )
    )
    if consumed.rowcount != 1:  # type: ignore[attr-defined]
        await db.rollback()
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, f"Kuota harian tercapai ({max_uploads} file/hari)."
        )
    await db.refresh(user)
    # Upload file
    file_url = await storage.upload(data, file.filename or "presentation.pptx")
    title = file.filename or "Materi Tanpa Judul"
    # Generate summary via LLM
    api_key = settings.llm_api_key
    summary_dict = None
    if api_key:
        try:
            summary_dict = await ai.generate_summary(extracted, api_key, settings.llm_model)
        except Exception:
            # Graceful degradation: material is saved and the summary can be retried.
            logger.exception("Ringkasan AI gagal dibuat untuk %s", title)
    # Save material
    material = Material(
        user_id=user.id,
        title=title.replace(".pptx", "").replace(".ppt", ""),
        file_url=file_url,
        slide_count=slides,
        raw_extracted_text=extracted,
        summary_payload=summary_dict,
    )
    db.add(material)
    await db.commit()
    await db.refresh(material)
    return _material_read(material)


@router.get("", response_model=list[MaterialRead])
async def list_materials(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Material).where(Material.user_id == user.id).order_by(Material.created_at.desc())
    )
    materials = result.scalars().all()
    return [_material_read(m) for m in materials]


@router.get("/{material_id}", response_model=MaterialRead)
async def get_material(
    material_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Material).where(Material.id == material_id, Material.user_id == user.id)
    )
    m = result.scalar_one_or_none()
    if not m:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Materi tidak ditemukan")
    return _material_read(m)


@router.get("/{material_id}/summary")
async def get_summary(
    material_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Material).where(Material.id == material_id, Material.user_id == user.id)
    )
    m = result.scalar_one_or_none()
    if not m:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Materi tidak ditemukan")
    if not m.summary_payload:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Ringkasan belum tersedia")
    return m.summary_payload


@router.post(
    "/{material_id}/summary/retry",
    response_model=MaterialRead,
    dependencies=[_upload_limit],
)
async def retry_summary(
    material_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Regenerate a missing summary after an LLM failure at upload time.

    Only for materials that have NO summary yet: a cached summary is never
    replaced, so the "never re-call the LLM for a stored summary" guarantee
    (PRD US-3.2) holds.
    """
    result = await db.execute(
        select(Material).where(Material.id == material_id, Material.user_id == user.id)
    )
    m = result.scalar_one_or_none()
    if not m:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Materi tidak ditemukan")
    if m.summary_payload:
        raise HTTPException(status.HTTP_409_CONFLICT, "Ringkasan sudah tersedia")
    if not m.raw_extracted_text:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Teks materi tidak tersimpan")
    api_key = settings.llm_api_key
    if not api_key:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "Layanan AI belum dikonfigurasi"
        )
    try:
        summary_dict = await ai.generate_summary(
            m.raw_extracted_text, api_key, settings.llm_model
        )
    except Exception as e:
        logger.exception("Percobaan ulang ringkasan gagal untuk material %s", material_id)
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY, "Gagal membuat ringkasan, coba lagi nanti"
        ) from e
    m.summary_payload = summary_dict
    db.add(m)
    await db.commit()
    await db.refresh(m)
    return _material_read(m)
