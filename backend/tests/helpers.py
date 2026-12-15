"""Shared test helpers (importable from any test file)."""

import io


def make_pptx(
    slides: int = 2,
    text: str = (
        "Materi machine learning, statistika, dan evaluasi model prediksi. "
    )
    * 3,
    notes: str | None = None,
    with_table: bool = False,
) -> bytes:
    """Build an in-memory .pptx for tests."""
    from pptx import Presentation
    from pptx.util import Inches

    prs = Presentation()
    layout = prs.slide_layouts[5]  # Title Only
    for i in range(slides):
        slide = prs.slides.add_slide(layout)
        slide.shapes.title.text = f"Topik {i + 1}"
        box = slide.shapes.add_textbox(Inches(1), Inches(2), Inches(6), Inches(2))
        box.text_frame.text = text
        if with_table:
            tbl = slide.shapes.add_table(
                2, 2, Inches(1), Inches(4), Inches(6), Inches(1)
            ).table
            tbl.cell(0, 0).text = "Konsep"
            tbl.cell(0, 1).text = "Definisi"
            tbl.cell(1, 0).text = "Akurasi"
            tbl.cell(1, 1).text = "Rasio prediksi benar"
        if notes:
            slide.notes_slide.notes_text_frame.text = notes
    buf = io.BytesIO()
    prs.save(buf)
    return buf.getvalue()