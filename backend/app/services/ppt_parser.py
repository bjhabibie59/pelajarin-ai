"""PPT/PPTX text extraction service.

Extraction rules per SKILL.md §1:
1. Every slide is prefixed with an explicit ``[Slide N]`` marker (N starts at 1)
   so the LLM can cite slide numbers in summaries and AI Tutor answers.
2. Extract text frames, table rows (cells joined with `` | ``) and speaker
   notes (labelled ``[Catatan Pembicara]: ...``).
3. If the total extracted content is under 100 characters, raise
   ``EmptySlideContentError`` so the upload is rejected cleanly.
"""

import io
from typing import BinaryIO

from pptx import Presentation
from pptx.exc import PackageNotFoundError, PythonPptxError

# OLE2 compound-file magic: legacy binary .ppt (python-pptx hanya mendukung .pptx).
_OLE2_MAGIC = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"


class EmptySlideContentError(Exception):
    """Diangkat ketika slide total berisi < 100 karakter teks yang terekstrak."""


class PPTParserError(Exception):
    """Error umum saat parsing file PPT."""


class LegacyPPTFormatError(PPTParserError):
    """Format .ppt lama (biner) tidak didukung; pengguna harus menyimpan ulang sebagai .pptx."""


def _is_legacy_ppt(stream: BinaryIO) -> bool:
    head = stream.read(8)
    stream.seek(0)
    return head == _OLE2_MAGIC


def extract_text(stream: BinaryIO | bytes) -> str:
    """Ekstrak seluruh teks dari file PPT/PPTX.

    Aturan per SKILL.md:
    1. Setiap slide diawali [Slide N] (N dimulai dari 1)
    2. Ekstrak teks, tabel (pemisah " | "), dan Speaker Notes ([Catatan Pembicara])
    3. Jika total karakter < 100, angkat EmptySlideContentError
    """
    if isinstance(stream, bytes):
        stream = io.BytesIO(stream)
    if _is_legacy_ppt(stream):
        raise LegacyPPTFormatError(
            "Format .ppt lama tidak didukung. Simpan ulang file sebagai .pptx "
            "(File > Save As di PowerPoint/LibreOffice/Google Slides) lalu unggah kembali."
        )
    try:
        prs = Presentation(stream)
    except (PackageNotFoundError, PythonPptxError) as e:
        raise PPTParserError(f"Gagal membuka file PPT: {e}") from e
    except Exception as e:
        raise PPTParserError(f"Gagal membuka file PPT: {e}") from e

    lines: list[str] = []

    for idx, slide in enumerate(prs.slides, start=1):
        lines.append(f"[Slide {idx}]")

        # Ekstrak teks dari shapes
        for shape in slide.shapes:
            if shape.has_text_frame:
                for para in shape.text_frame.paragraphs:
                    text = para.text.strip()
                    if text:
                        lines.append(text)

            # Ekstrak tabel
            if shape.has_table:
                table = shape.table
                for row in table.rows:
                    row_texts = [cell.text.strip() for cell in row.cells]
                    lines.append(" | ".join(t for t in row_texts if t))

        # Ekstrak speaker notes
        if slide.has_notes_slide and slide.notes_slide.notes_text_frame:
            notes = slide.notes_slide.notes_text_frame.text.strip()
            if notes:
                lines.append(f"[Catatan Pembicara]: {notes}")

        lines.append("")

    combined = "\n".join(lines).strip()
    if len(combined) < 100:
        raise EmptySlideContentError(
            "File PPT tidak memiliki cukup teks untuk diproses. "
            "Pastikan slide berisi teks yang dapat dibaca (bukan hanya gambar)."
        )
    return combined


def count_slides(stream: BinaryIO | bytes) -> int:
    """Hitung jumlah slide tanpa ekstrak teks penuh."""
    try:
        if isinstance(stream, bytes):
            stream = io.BytesIO(stream)
        prs = Presentation(stream)
        return len(prs.slides)
    except Exception:
        return 0
