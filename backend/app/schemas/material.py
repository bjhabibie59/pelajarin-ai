"""Structured-output schemas for material summaries (see SKILL.md §2)."""

from pydantic import BaseModel, Field


class KeyTakeaway(BaseModel):
    point: str = Field(..., description="Poin inti atau konsep penting yang wajib dipahami")
    slide_ref: int = Field(..., description="Nomor slide rujukan utama")


class SummaryPayload(BaseModel):
    title: str = Field(..., description="Judul utama materi yang dirangkum dari keseluruhan PPT")
    overview: str = Field(..., description="Gambaran umum materi dalam 2-3 kalimat padat")
    summary_markdown: str = Field(
        ...,
        description=(
            "Ringkasan lengkap dan terstruktur dalam format Markdown menggunakan subjudul topik, "
            "bullet points, bold untuk istilah kunci, serta sitasi [Slide N]"
        ),
    )
    key_takeaways: list[KeyTakeaway] = Field(
        ...,
        min_length=3,
        max_length=8,
        description="Daftar 3-8 kesimpulan atau poin paling krusial dari presentasi",
    )
