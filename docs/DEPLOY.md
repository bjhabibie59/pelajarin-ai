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

### 3a. Klik-per-klik pertama kali

1. Buka https://railway.com, daftar/masuk dengan akun GitHub.
2. Klik **New Project** > **Deploy from GitHub repo** > izinkan Railway
   mengakses repo `bjhabibie59/pelajarin-ai` > pilih repo itu > **Deploy Now**.
3. Service baru langsung dibuat. Buka service itu > **Settings**:
   - **Source > Root Directory**: isi `backend` (WAJIB: Dockerfile ada di sana).
   - Railway otomatis memakai `backend/Dockerfile` dan `backend/railway.toml`
     (health check `/health`).
4. Tambahkan database: di project, klik **+ New** > **Database** > **PostgreSQL**.
5. Buka service backend > tab **Variables**, lalu tambahkan (semua satu per satu):

       ENVIRONMENT=production
       DEBUG=false
       JWT_SECRET=<python3 -c "import secrets;print(secrets.token_urlsafe(48))">
       DATABASE_URL=${{Postgres.DATABASE_URL}}
       GEMINI_API_KEY=<key kamu>
       LLM_PROVIDER=gemini
       LLM_MODEL=gemini-3.5-flash-lite
       CORS_ORIGINS=https://<domain-frontend>
       FRONTEND_URL=https://<domain-frontend>

   Untuk `DATABASE_URL` pakai tombol **Add Reference** > pilih `Postgres` >
   `DATABASE_URL` agar nilainya ikut berubah jika database di-reset.
   Railway mengirim format `postgresql://...`; app menormalkannya sendiri
   ke `postgresql+asyncpg://` (lihat `app/config.py`).
6. (Disarankan) Variables storage R2: `STORAGE_ENDPOINT`, `STORAGE_ACCESS_KEY`,
   `STORAGE_SECRET_KEY`, `STORAGE_BUCKET`. Tanpa ini file disimpan di disk
   container yang **hilang saat redeploy**.
   Alternatif sementara: klik **+ New** > **Volume**, mount ke `/app/uploads`.
7. Tab **Networking** > **Generate Domain**. Salin URL `https://...railway.app`.
8. Railway otomatis build dan deploy. Tunggu sampai status hijau (health check
   `/health` lulus). Cek log jika merah: **Deployments** > log build.

### 3b. Verifikasi

    curl https://<domain-railway>/health
    # {"status":"healthy"}

Jika gagal start karena `JWT_SECRET`, berarti variabel itu belum terisi
(app sengaja menolak boot di production dengan secret default).

## 4. Frontend (Vercel)

1. Buka https://vercel.com, masuk dengan GitHub, klik **Add New...** > **Project**,
   import repo `bjhabibie59/pelajarin-ai`.
2. Di form import:
   - **Root Directory**: pilih `frontend` (klik Edit).
   - Framework: Next.js (otomatis).
   - **Environment Variables**:

         API_PROXY_TARGET=https://<domain-backend-railway>

   Browser memanggil `/api/*` di domain Vercel sendiri, lalu Next meneruskannya ke Railway
   (rewrite di `next.config.mjs`). Jangan set `NEXT_PUBLIC_API_BASE_URL` di production
   kecuali backend dan frontend memang satu domain.
3. Klik **Deploy**. Salin URL hasilnya, mis. `https://pelajarin-ai.vercel.app`.
4. Kembali ke Railway: isi `CORS_ORIGINS` dan `FRONTEND_URL` di service backend
   dengan URL Vercel itu, lalu redeploy (Railway restart otomatis saat variables berubah).

### Urutan penting

Vercel butuh URL Railway (`API_PROXY_TARGET`), dan Railway butuh URL Vercel
(`CORS_ORIGINS`). Jadi: deploy Railway dulu tanpa CORS final, lalu Vercel,
lalu perbarui CORS di Railway.

## 5. Cookie & domain (penting)

- Dengan proxy same-origin (bagian 4), browser hanya melihat satu origin
  (domain Vercel), jadi `COOKIE_SAMESITE=lax` sudah cukup dan paling aman.
- Hanya jika frontend benar-benar memanggil backend beda domain langsung
  (tanpa proxy): set `COOKIE_SAMESITE=none`. Browser hanya menerima
  SameSite=None jika cookie `Secure`; `Secure` otomatis aktif saat
  `ENVIRONMENT=production` (HTTPS), dan Safari/Firefox bisa memblokirnya.
- Pastikan `CORS_ORIGINS` tepat sama dengan origin frontend (termasuk https tanpa
  trailing slash), karena backend memakainya juga untuk cek Origin anti-CSRF.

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
