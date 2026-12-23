'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, FileText, Plus, RefreshCw } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/components/SessionProvider/SessionProvider';
import { formatDate } from '@/lib/utils';
import type { Material, PublicConfig } from '@/lib/types';

export default function DashboardPage() {
  const router = useRouter();
  const { user, loading: sessionLoading } = useSession();
  const [materials, setMaterials] = useState<Material[]>([]);
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Riwayat bersifat pribadi: tanpa sesi, arahkan ke halaman masuk.
  useEffect(() => {
    if (!sessionLoading && !user) router.replace('/auth');
  }, [sessionLoading, user, router]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setMaterials(await api.listMaterials());
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat riwayat. Periksa koneksi lalu coba lagi.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Tunggu sesi selesai dicek: tanpa sesi, halaman ini langsung redirect.
    if (sessionLoading || !user) return;
    void load();
    // Batas kuota berasal dari /api/config supaya tidak ada angka hard-coded.
    api
      .getConfig()
      .then(setConfig)
      .catch(() => {
        /* biarkan null: teks kuota generik */
      });
  }, [load, user, sessionLoading]);

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 md:px-6 md:py-10">
      <header className="flex items-center justify-between gap-4">
        <div>
          <p className="bp-label">Riwayat</p>
          <h1 className="text-2xl font-bold uppercase tracking-[0.12em]">
            Dashboard
          </h1>
          <p className="bp-muted text-sm">
            Riwayat ringkasan tersimpan.
            {config &&
              (user?.plan_type === 'pro'
                ? ' Pro: unggah tanpa batas.'
                : ` Free tier: ${config.free_daily_uploads} file/hari.`)}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            onClick={() => void load()}
            disabled={loading}
            aria-label="Muat ulang"
            className="bp-btn-outline p-2 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <Link href="/" className="bp-btn inline-flex items-center gap-1.5">
            <Plus className="h-4 w-4" /> Unggah PPT
          </Link>
        </div>
      </header>

      {error && (
        <div className="flex items-start gap-3 border border-[rgba(255,120,120,0.5)] bg-[rgba(255,60,60,0.12)] p-4 text-sm">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="flex-1">
            <p className="font-medium uppercase tracking-[0.08em]">
              Gagal memuat dashboard
            </p>
            <p>{error}</p>
          </div>
          <button onClick={() => void load()} className="bp-btn-outline px-3 py-1">
            Coba lagi
          </button>
        </div>
      )}

      {loading && !error && (
        <ul className="space-y-3">
          {[0, 1, 2].map((i) => (
            <li key={i} className="bp-card flex items-center justify-between px-5 py-4">
              <div className="w-full space-y-2">
                <div className="h-4 w-1/2 animate-pulse rounded bg-[rgba(150,185,255,0.2)]" />
                <div className="h-3 w-1/4 animate-pulse rounded bg-[rgba(150,185,255,0.12)]" />
              </div>
              <div className="h-3 w-8 animate-pulse rounded bg-[rgba(150,185,255,0.12)]" />
            </li>
          ))}
        </ul>
      )}

      {!loading && !error && materials.length === 0 && (
        <div className="bp-card flex flex-col items-center gap-3 px-6 py-16 text-center">
          <FileText className="h-10 w-10 text-[#d9a93f]" />
          <p className="font-semibold uppercase tracking-[0.1em]">
            Belum ada ringkasan. Unggah PPT pertamamu!
          </p>
          <Link href="/" className="bp-btn mt-1 inline-flex items-center gap-2">
            Unggah sekarang
          </Link>
        </div>
      )}

      {!loading && !error && materials.length > 0 && (
        <ul className="space-y-3">
          {materials.map((m) => (
            <li key={m.id}>
              <Link
                href={`/workspace/${m.id}`}
                className="bp-card flex items-center justify-between gap-4 px-5 py-4 transition hover:border-[#d9a93f]"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold uppercase tracking-[0.08em]">
                    {m.title}
                  </p>
                  <p className="bp-muted text-xs uppercase tracking-[0.1em]">
                    {m.slide_count} slide · {formatDate(m.created_at)}
                    {!m.summary_payload && ' · ringkasan diproses'}
                  </p>
                </div>
                <span className="bp-label shrink-0">Buka →</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
