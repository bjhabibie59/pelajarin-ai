"""Unit tests for the PPT extraction contract (SKILL.md $1)."""

import io

import pytest

from app.services.ppt_parser import (
    EmptySlideContentError,
    LegacyPPTFormatError,
    extract_text,
)

from tests.helpers import make_pptx


def test_extract_marks_each_slide():
    text = extract_text(io.BytesIO(make_pptx(slides=3)))
    assert "[Slide 1]" in text
    assert "[Slide 2]" in text
    assert "[Slide 3]" in text


def test_extract_includes_table_rows():
    text = extract_text(io.BytesIO(make_pptx(with_table=True)))
    assert "Konsep | Definisi" in text
    assert "Akurasi | Rasio prediksi benar" in text


def test_extract_includes_speaker_notes():
    text = extract_text(io.BytesIO(make_pptx(notes="Penjelasan tambahan")))
    assert "[Catatan Pembicara]: Penjelasan tambahan" in text


def test_empty_content_raises():
    with pytest.raises(EmptySlideContentError):
        extract_text(io.BytesIO(make_pptx(slides=1, text="")))


def test_legacy_ppt_rejected_cleanly():
    legacy = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" + b"\x00" * 2048
    with pytest.raises(LegacyPPTFormatError, match="pptx"):
        extract_text(io.BytesIO(legacy))


def test_garbage_bytes_rejected():
    with pytest.raises(Exception):
        extract_text(io.BytesIO(b"not a presentation at all"))
