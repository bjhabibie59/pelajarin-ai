'use client';

import { FormEvent, useState } from 'react';
import { RotateCcw, Send } from 'lucide-react';
import type { ChatMessage } from '@/lib/types';

interface AiTutorChatProps {
  messages: ChatMessage[];
  onSend: (content: string) => Promise<void> | void;
  disabled?: boolean;
  /** Kuota pesan AI Tutor tersisa untuk file ini (Free tier: 10/file). */
  remainingQuota?: number;
  /** Pesan error kiriman terakhir; bila ada, tampilkan banner + tombol coba lagi. */
  error?: string | null;
  className?: string;
}

/** Panel kanan workspace: tanya jawab kontekstual terhadap materi yang dibuka. */
export function AiTutorChat({
  messages,
  onSend,
  disabled = false,
  remainingQuota,
  error,
  className,
}: AiTutorChatProps) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  async function send(content: string) {
    setSending(true);
    try {
      await onSend(content);
      setInput('');
    } catch {
      /* biarkan parent (workspace) menampilkan pesan error; input dipertahankan */
    } finally {
      setSending(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const content = input.trim();
    if (!content || sending || disabled) return;
    await send(content);
  }

  return (
    <div className={`flex h-full flex-col ${className ?? ''}`}>
      <div className="flex items-center justify-between border-b border-dashed border-[rgba(150,185,255,0.45)] px-4 py-3">
        <h2 className="font-semibold uppercase tracking-[0.12em]">{'AI Tutor'}</h2>
        {typeof remainingQuota === 'number' && (
          <span className="bp-label">
            Sisa kuota: {remainingQuota}
          </span>
        )}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.length === 0 && (
          <p className="bp-muted text-sm">
            Tanyakan apa pun tentang isi materi ini, misal: &quot;Jelaskan rumus di
            Slide 8 dengan analogi sederhana&quot;.
          </p>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={
              m.role === 'user'
                ? 'ml-auto max-w-[85%] border border-[#d9a93f] bg-[rgba(217,169,63,0.12)] px-3 py-2 text-sm text-white'
                : 'bp-card mr-auto max-w-[85%] whitespace-pre-wrap px-3 py-2 text-sm text-[#e6edff]'
            }
          >
            {m.content}
          </div>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 border-t border-[rgba(255,120,120,0.5)] bg-[rgba(255,60,60,0.12)] px-4 py-2 text-xs"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void send(input.trim())}
            disabled={sending || disabled || !input.trim()}
            className="bp-btn-outline inline-flex shrink-0 items-center gap-1 px-2 py-1 disabled:opacity-50"
          >
            <RotateCcw className="h-3 w-3" /> Coba lagi
          </button>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-dashed border-[rgba(150,185,255,0.45)] p-3"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Tulis pertanyaan..."
          disabled={disabled || sending}
          className="bp-input flex-1 disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={disabled || sending || !input.trim()}
          className="bp-btn p-2 disabled:opacity-50"
          aria-label="Kirim pesan"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
