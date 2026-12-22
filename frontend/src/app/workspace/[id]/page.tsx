'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { AiTutorChat } from '@/components/AiTutorChat/AiTutorChat';
import { SummaryViewer } from '@/components/SummaryViewer/SummaryViewer';
import { useSession } from '@/components/SessionProvider/SessionProvider';
import { api } from '@/lib/api';
import type { ChatMessage, Material, PublicConfig, User } from '@/lib/types';

interface WorkspacePageProps {
  params: Promise<{ id: string }>;
}

/**
 * Study workspace split-screen: ringkasan terstruktur (kiri) + AI Tutor (kanan),
 * disambungkan ke api.getMaterial(id) dan api.listChat(id).
 */
export default function WorkspacePage({ params }: WorkspacePageProps) {
  const { id } = use(params);
  const router = useRouter();
  const { user: sessionUser, loading: sessionLoading } = useSession();

  const [material, setMaterial] = useState<Material | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const [materialData, chatHistory] = await Promise.all([
        api.getMaterial(id),
        api.listChat(id),
      ]);
      setMaterial(materialData);
      setMessages(chatHistory);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat materi. Periksa koneksi lalu coba lagi.',
      );
    } finally {
      setLoading(false);
    }

    // Profil user + batas kuota publik (abaikan jika belum login / offline).
    try {
      const [me, cfg] = await Promise.all([api.me(), api.getConfig()]);
      setUser(me);
      setConfig(cfg);
    } catch {
      /* biarkan null: kuota tidak ditampilkan */
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  // Cookie sesi habis / belum login: arahkan ke halaman masuk kapan pun.
  useEffect(() => {
    if (!sessionLoading && !sessionUser) router.replace('/auth');
  }, [sessionLoading, sessionUser, router]);

  async function handleSend(content: string) {
    if (!material) return;
    setChatError(null);
    // Tampilkan pesan user segera: kuota dihitung dari state ini, jadi tanpa
    // entri ini angka "Sisa kuota" tidak berkurang sampai halaman di-reload.
    const optimistic: ChatMessage = {
      id: `local-${Date.now()}`,
      material_id: material.id,
      role: 'user',
      content,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimistic]);
    try {
      const sent = await api.sendChat(material.id, content);
      setMessages((prev) => [...prev, sent]);
    } catch (err) {
      // Kiriman gagal: buang pesan sementara agar kuota tidak salah hitung.
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
      setChatError(
        err instanceof Error ? err.message : 'Gagal mengirim pesan, coba lagi.',
      );
      throw err; // biarkan AiTutorChat tahu kiriman gagal (input tetap tersimpan)
    }
  }

  async function handleRetrySummary() {
    if (!material) return;
    setRetrying(true);
    setRetryError(null);
    try {
      setMaterial(await api.retrySummary(material.id));
    } catch (err) {
      setRetryError(
        err instanceof Error ? err.message : 'Gagal membuat ringkasan, coba lagi.',
      );
    } finally {
      setRetrying(false);
    }
  }

  const isPro = user?.plan_type === 'pro';
  const userMessageCount = messages.filter((m) => m.role === 'user').length;
  const remainingQuota =
    isPro || !config // Pro atau config belum termuat: jangan tampilkan angka
      ? undefined
      : Math.max(config.free_tutor_messages - userMessageCount, 0);

  if (error) {
    return (
      <main className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center gap-4 px-6 text-center">
        <AlertCircle className="h-10 w-10 text-red-500" />
        <h1 className="text-xl font-bold">Gagal memuat workspace</h1>
        <p className="text-sm text-slate-600">{error}</p>
        <div className="flex gap-3">
          <button
            onClick={() => void load()}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <RefreshCw className="h-4 w-4" /> Coba lagi
          </button>
          <Link
            href="/dashboard"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Kembali ke dashboard
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="grid h-[calc(100vh-3.5rem)] grid-cols-1 md:grid-cols-2">
      <section className="overflow-y-auto border-r border-slate-200 bg-slate-50 p-6 dark:border-slate-800 dark:bg-slate-900">
        {loading ? (
          <PanelSpinner label="Memuat ringkasan..." />
        ) : material ? (
          <>
            <p className="mb-4 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Workspace · {material.title} · {material.slide_count} slide
            </p>
            {material.summary_payload ? (
              <SummaryViewer summary={material.summary_payload} />
            ) : (
              <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-slate-300 bg-white p-6 text-center dark:border-slate-700 dark:bg-slate-950">
                <p className="text-sm text-slate-500 dark:text-slate-400">Ringkasan belum tersedia</p>
                {retryError && (
                  <p className="text-xs text-red-600 dark:text-red-400">{retryError}</p>
                )}
                <button
                  type="button"
                  onClick={() => void handleRetrySummary()}
                  disabled={retrying}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {retrying ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )}
                  {retrying ? 'Memproses...' : 'Buat ringkasan'}
                </button>
              </div>
            )}
          </>
        ) : null}
      </section>

      <section className="flex min-h-0 flex-col bg-white dark:bg-slate-950">
        {loading ? (
          <PanelSpinner label="Memuat riwayat chat..." />
        ) : (
          <>
            {chatError && (
              <p className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
                {chatError}
              </p>
            )}
            <AiTutorChat
              className="h-full min-h-0 flex-1"
              messages={messages}
              onSend={handleSend}
              disabled={!material}
              remainingQuota={remainingQuota}
            />
          </>
        )}
      </section>
    </main>
  );
}

function PanelSpinner({ label }: { label: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 py-16 text-slate-500">
      <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
      <p className="text-sm">{label}</p>
    </div>
  );
}
