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
        <AlertCircle className="h-10 w-10 text-[#d9a93f]" />
        <h1 className="text-xl font-bold uppercase tracking-[0.1em]">
          Gagal memuat workspace
        </h1>
        <p className="bp-muted text-sm">{error}</p>
        <div className="flex gap-3">
          <button onClick={() => void load()} className="bp-btn inline-flex items-center gap-2">
            <RefreshCw className="h-4 w-4" /> Coba lagi
          </button>
          <Link href="/dashboard" className="bp-btn-outline">
            Kembali ke dashboard
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="grid h-[calc(100vh-3.5rem)] grid-cols-1 md:grid-cols-2">
      <section className="overflow-y-auto border-b border-dashed border-[rgba(150,185,255,0.45)] p-6 md:border-b-0 md:border-r">
        {loading ? (
          <PanelSpinner label="Memuat ringkasan..." />
        ) : material ? (
          <>
            <p className="bp-label mb-4">
              Workspace · {material.title} · {material.slide_count} slide
            </p>
            {material.summary_payload ? (
              <SummaryViewer summary={material.summary_payload} />
            ) : (
              <div className="bp-card flex flex-col items-center gap-3 p-6 text-center">
                <p className="bp-muted text-sm">Ringkasan belum tersedia</p>
                {retryError && <p className="text-xs text-[#ffb4a8]">{retryError}</p>}
                <button
                  type="button"
                  onClick={() => void handleRetrySummary()}
                  disabled={retrying}
                  className="bp-btn inline-flex items-center gap-2 disabled:opacity-60"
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

      <section className="flex min-h-0 flex-col bg-[rgba(8,24,56,0.35)]">
        {loading ? (
          <PanelSpinner label="Memuat riwayat chat..." />
        ) : (
          <>
            {chatError && (
              <p className="border-b border-dashed border-[rgba(255,120,120,0.5)] bg-[rgba(255,60,60,0.12)] px-4 py-2 text-xs">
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
    <div className="flex h-full flex-col items-center justify-center gap-3 py-16">
      <Loader2 className="h-6 w-6 animate-spin text-[#d9a93f]" />
      <p className="bp-muted text-sm">{label}</p>
    </div>
  );
}
