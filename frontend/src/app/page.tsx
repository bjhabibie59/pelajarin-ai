'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FilePlus2, Loader2, Search, UploadCloud } from 'lucide-react';
import { UploadDropzone } from '@/components/UploadDropzone/UploadDropzone';
import { useSession } from '@/components/SessionProvider/SessionProvider';
import { api } from '@/lib/api';
import type { Material } from '@/lib/types';

export default function HomePage() {
  const router = useRouter();
  const { user, loading: sessionLoading } = useSession();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [query, setQuery] = useState('');

  // Halaman unggah hanya untuk user yang sudah login.
  useEffect(() => {
    if (!sessionLoading && !user) router.replace('/auth');
  }, [sessionLoading, user, router]);

  const load = useCallback(async () => {
    try {
      setMaterials(await api.listMaterials());
    } catch {
      /* biarkan daftar kosong; error utama tetap ditampilkan */
    }
  }, []);

  useEffect(() => {
    if (user) void load();
  }, [user, load]);

  async function handleUpload(file: File) {
    setUploading(true);
    setError(null);
    try {
      const material = await api.uploadMaterial(file);
      await load();
      router.push(`/workspace/${material.id}`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unggah gagal. Pastikan file .pptx valid lalu coba lagi.',
      );
      setUploading(false);
    }
  }

  if (sessionLoading || !user) {
    return (
      <main className="flex min-h-[calc(100vh-3.5rem)] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#d9a93f]" />
      </main>
    );
  }

  const filtered = materials.filter((m) =>
    m.title.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 md:px-6">
      {/* Search bar + aksi: meniru mockup (search di atas, aksi kanan). */}
      <div className="flex items-center gap-3">
        <div className="flex flex-1 items-center gap-2 border border-dashed border-[rgba(150,185,255,0.45)] bg-[rgba(13,35,86,0.55)] px-3 py-2.5">
          <Search className="h-4 w-4 text-[#a9c0e8]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari materi..."
            className="w-full bg-transparent text-sm uppercase tracking-[0.12em] text-white outline-none placeholder:text-[rgba(169,192,232,0.6)]"
          />
        </div>
        <button
          type="button"
          onClick={() => router.push('/dashboard')}
          className="hidden items-center gap-2 border border-dashed border-[rgba(150,185,255,0.45)] px-3 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#a9c0e8] hover:border-[#d9a93f] hover:text-[#d9a93f] sm:inline-flex"
        >
          <FilePlus2 className="h-4 w-4" /> Lihat materi
        </button>
      </div>

      {/* Kartu aksi utama: unggah PPT */}
      <section className="bp-card-solid mt-6 p-6">
        <p className="bp-label">Fitur Utama</p>
        <h1 className="mt-1 text-2xl font-bold uppercase tracking-[0.1em] sm:text-3xl">
          Unggah Presentasi
        </h1>
        <p className="bp-muted mt-1 text-sm">
          Ubah <span className="font-mono">.pptx</span> /{' '}
          <span className="font-mono">.ppt</span> menjadi ringkasan terstruktur
          dengan sitasi slide dan AI Tutor kontekstual.
        </p>
        <div className="mt-5">
          <UploadDropzone onUpload={handleUpload} disabled={uploading} />
        </div>

        {uploading && (
          <p className="mt-4 flex items-center justify-center gap-2 text-sm text-[#d9a93f]">
            <Loader2 className="h-4 w-4 animate-spin" />
            Menganalisis slide dan menyusun ringkasan... jangan tutup halaman ini.
          </p>
        )}

        {error && (
          <p className="mt-4 border border-[rgba(255,120,120,0.5)] bg-[rgba(255,60,60,0.12)] px-3 py-2 text-center text-sm">
            {error}
          </p>
        )}
      </section>

      {/* Daftar materi terakhir */}
      <section className="mt-8">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold uppercase tracking-[0.12em]">
            Materi Terbaru
          </h2>
          <span className="bp-label">Fitur Edu</span>
        </div>

        {query && filtered.length === 0 && (
          <p className="bp-card mt-4 px-4 py-6 text-center bp-muted">
            Tidak ada materi yang cocok dengan &quot;{query}&quot;.
          </p>
        )}

        {filtered.length === 0 && !query ? (
          <p className="bp-card mt-4 px-6 py-10 text-center bp-muted">
            Belum ada ringkasan. Unggah PPT pertamamu.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {filtered.map((m) => (
              <li key={m.id}>
                <Link
                  href={`/workspace/${m.id}`}
                  className="bp-card flex items-center gap-4 px-4 py-4 transition hover:border-[#d9a93f]"
                >
                  <UploadCloud className="h-6 w-6 shrink-0 text-[#d9a93f]" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold uppercase tracking-[0.08em]">
                      {m.title}
                    </p>
                    <p className="bp-muted mt-0.5 text-xs uppercase tracking-[0.1em]">
                      {m.slide_count} slide · {m.created_at.slice(0, 10)}
                      {!m.summary_payload && ' · ringkasan diproses'}
                    </p>
                  </div>
                  <span className="bp-label shrink-0">Buka →</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
