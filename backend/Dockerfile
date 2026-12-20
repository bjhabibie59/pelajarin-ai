# Backend image for production (FastAPI + uvicorn).
# Build from the repository root so only backend/ goes into the context:
#   docker build -f backend/Dockerfile -t ai-pelajarin-api backend
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app

# Uploads fallback (local storage) lives here; mount a volume if used.
RUN mkdir -p /app/uploads

# Never run as root in production.
RUN useradd --create-home --uid 10001 appuser \
    && chown -R appuser:appuser /app
USER appuser

EXPOSE 8000

# PORT is provided by most platforms (Railway/Fly/Render); default 8000.
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*'"]
