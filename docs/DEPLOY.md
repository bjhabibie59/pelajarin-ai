# Deploy Guide

Panduan ini sudah disesuaikan dengan kode di repo ini (cookie auth, CORS, JSONB, R2).

## 0. Prasyarat akun

- Vercel (frontend Next.js)
- Railway / Fly.io / Render (backend FastAPI via Docker)
- PostgreSQL managed: Supabase atau Neon
- Cloudflare R2 (atau S3-compatible) untuk file PPT
- API key Gemini atau OpenAI

## 1. Database (Supabase / Neon)

1. Buat project PostgreSQL, ambil connection string.
2. Pakai driver async: ganti skema `postgresql://` menjadi `postgresql+asyncpg://`.
   Jika provider memberi `?sslmode=require`, asyncpg membutuhkannya juga; salin seluruh query string.
3. Tabel dibuat otomatis saat backend start (`init_db`). `summary_payload` otomatis JSONB di PostgreSQL.

## 2. Object storage (Cloudflare R2)

1. Buat bucket, misalnya `pelajarin-uploads`.
2. Buat API token S3 (Access Key + Secret).
3. Endpoint berbentuk `https://<account-id>.r2.cloudflarestorage.com`.

## 3. Backend (Railway)

1. Railway: New Project > Deploy from GitHub repo (`bjhabibie59/pelajarin-ai`), service `backend`.
2. Settings > Build: Dockerfile path `backend/Dockerfile`, root directory `backend`.
3. Database paling mudah: tombol **+ New > Database > PostgreSQL** di project yang sama.
   Railway otomatis mengisi `DATABASE_URL` ke service backend (format `postgresql://...?sslmode=...`).
   App menormalkannya sendiri ke `postgresql+asyncpg://` dan `sslmode` -> `ssl`.
4. Generate domain publik: Settings > Networking > Generate Domain (https).

Environment variables wajib:

    ENVIRONMENT=production
    DEBUG=false
    JWT_SECRET=<acak, minimal 32 karakter>   # app menolak start jika masih default
    DATABASE_URL=${{Postgres.DATABASE_URL}}  # atau sudah otomatis dari database Railway
    CORS_ORIGINS=https://<domain-frontend>   # mis. https://pelajarin.vercel.app
    FRONTEND_URL=https://<domain-frontend>
    GEMINI_API_KEY=...
    LLM_PROVIDER=gemini
    LLM_MODEL=gemini-3.5-flash-lite
    STORAGE_ENDPOINT=https://<account>.r2.cloudflarestorage.com
    STORAGE_ACCESS_KEY=...
    STORAGE_SECRET_KEY=...
    STORAGE_BUCKET=pelajarin-uploads
    COOKIE_SAMESITE=lax       # lihat bagian 5

Generator JWT_SECRET:

    python3 -c "import secrets; print(secrets.token_urlsafe(48))"

## 4. Frontend (Vercel)

1. Import repo di Vercel, root directory `frontend` (framework Next.js otomatis terdeteksi).
2. Environment variable:

       API_PROXY_TARGET=https://<domain-backend-railway>

   Browser memanggil `/api/*` di domain Vercel sendiri, lalu Next meneruskannya ke Railway
   (rewrite di `next.config.mjs`). Jangan set `NEXT_PUBLIC_API_BASE_URL` di production
   kecuali backend dan frontend memang satu domain.

3. Deploy.

## 5. Cookie & domain (penting)

- Subdomain yang sama, misal `pelajarin.app` + `api.pelajarin.app`: `COOKIE_SAMESITE=lax` sudah cukup.
- Domain berbeda total (misal `frontend.vercel.app` + backend lain): set `COOKIE_SAMESITE=none`.
  Browser hanya menerima SameSite=None jika cookie `Secure`, dan `Secure` otomatis aktif saat `ENVIRONMENT=production` (HTTPS).
- Pastikan `CORS_ORIGINS` tepat sama dengan origin frontend (termasuk https dan tanpa trailing slash), karena backend memakainya juga untuk cek Origin anti-CSRF.

## 6. Checklist sebelum go-live

- [ ] `JWT_SECRET` acak >= 32 karakter (bukan default), `ENVIRONMENT=production`.
- [ ] HTTPS aktif di backend dan frontend.
- [ ] `CORS_ORIGINS` hanya domain frontend.
- [ ] Test lokal tetap hijau: `cd backend && python3 -m pytest -q` dan `cd frontend && npm test`.
- [ ] Smoke test production:
      1. Daftar akun di /auth, lalu cek DevTools > Application > Cookies: cookie `pelajarin_session` harus HttpOnly dan Secure.
      2. Unggah PPT, buka workspace, coba AI Tutor, klik Keluar (cookie hilang).
      3. `/docs` backend: pastikan hanya endpoint publik yang muncul tanpa error 500.
      4. Kirim login salah > 10x/menit: harus dapat 429.

## 7. Catatan operasional

- Upload file disimpan di R2; fallback lokal (`uploads/`) hanya untuk dev. Jika tetap memakai fallback di server, mount volume persisten.
- Rate limiter in-process: cukup untuk satu instance. Jika backend di-scale ke beberapa replika, pindahkan limiter ke Redis (interface `check` di `app/core/rate_limit.py` sudah disiapkan untuk itu).
- Schema dibuat via `create_all`; jika nanti sering mengubah kolom di production, tambahkan Alembic.
