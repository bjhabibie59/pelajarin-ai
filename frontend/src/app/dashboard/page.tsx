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
    <main className="mx-auto max-w-4xl space-y-6 px-6 py-10">
      <header className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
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
            className="rounded-lg border border-slate-300 bg-white p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" /> Unggah PPT
          </Link>
        </div>
      </header>

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="flex-1">
            <p className="font-medium">Gagal memuat dashboard</p>
            <p>{error}</p>
          </div>
          <button
            onClick={() => void load()}
            className="rounded-md border border-red-300 px-3 py-1 text-xs font-medium hover:bg-red-100 dark:border-red-800 dark:hover:bg-red-900"
          >
            Coba lagi
          </button>
        </div>
      )}

      {loading && !error && (
        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {[0, 1, 2].map((i) => (
            <li key={i} className="flex items-center justify-between px-5 py-4">
              <div className="w-full space-y-2">
                <div className="h-4 w-1/2 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
                <div className="h-3 w-1/4 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
              </div>
              <div className="h-3 w-8 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
            </li>
          ))}
        </ul>
      )}

      {!loading && !error && materials.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
          <FileText className="h-10 w-10 text-slate-400" />
          <p className="font-medium text-slate-700 dark:text-slate-300">
            Belum ada ringkasan. Unggah PPT pertamamu!
          </p>
          <Link
            href="/"
            className="mt-1 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Unggah sekarang
          </Link>
        </div>
      )}

      {!loading && !error && materials.length > 0 && (
        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {materials.map((m) => (
            <li key={m.id}>
              <Link
                href={`/workspace/${m.id}`}
                className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{m.title}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {m.slide_count} slide · {formatDate(m.created_at)}
                    {!m.summary_payload && ' · ringkasan diproses'}
                  </p>
                </div>
                <span className="shrink-0 text-sm text-indigo-600 dark:text-indigo-400">Buka →</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
