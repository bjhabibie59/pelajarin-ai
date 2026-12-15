# ai-pelajarin

Web EdTech berbasis AI: unggah presentasi (`.pptx`/`.ppt`) → Ringkasan Terstruktur + AI Tutor kontekstual.

Dokumen acuan: `PRD.md` (produk), `SKILL.md` (pipeline ekstraksi & skema LLM), `AGENT.md` (arsitektur & larangan).

## Struktur

    frontend/   Next.js (App Router) + TypeScript + Tailwind
    backend/    FastAPI + python-pptx + Pydantic v2 + PostgreSQL/SQLite (JSONB)

## Menjalankan

Backend:

    cd backend
    cp .env.example .env        # isi GEMINI_API_KEY atau OPENAI_API_KEY
    python3 -m uvicorn app.main:app --reload --port 8000

Frontend:

    cd frontend
    npm run dev                # http://localhost:3000

## Tests

Backend (pytest, isolasi SQLite otomatis):

    cd backend
    python3 -m pytest -q

Skema database otomatis dibuat saat pertama dijalankan (SQLite untuk dev, PostgreSQL untuk produksi via DATABASE_URL).

## Batasan arsitektur (dari AGENT.md)

- Tanpa flashcards/kuis/modul evaluasi.
- Tanpa vector database: teks PPT masuk langsung ke context window.
- Tanpa broker/worker berat (Celery, RabbitMQ, FFmpeg, Whisper): ekstraksi & LLM call async di endpoint FastAPI.
