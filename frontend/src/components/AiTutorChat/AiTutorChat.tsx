'use client';

import { FormEvent, useState } from 'react';
import { Send } from 'lucide-react';
import type { ChatMessage } from '@/lib/types';

interface AiTutorChatProps {
  messages: ChatMessage[];
  onSend: (content: string) => Promise<void> | void;
  disabled?: boolean;
  /** Kuota pesan AI Tutor tersisa untuk file ini (Free tier: 10/file). */
  remainingQuota?: number;
  className?: string;
}

/** Panel kanan workspace: tanya jawab kontekstual terhadap materi yang dibuka. */
export function AiTutorChat({
  messages,
  onSend,
  disabled = false,
  remainingQuota,
  className,
}: AiTutorChatProps) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const content = input.trim();
    if (!content || sending || disabled) return;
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

  return (
    <div className={`flex h-full flex-col ${className ?? ''}`}>
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        <h2 className="font-semibold">AI Tutor</h2>
        {typeof remainingQuota === 'number' && (
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Sisa kuota: {remainingQuota}
          </span>
        )}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.length === 0 && (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Tanyakan apa pun tentang isi materi ini, misal: &quot;Jelaskan rumus di
            Slide 8 dengan analogi sederhana&quot;.
          </p>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={
              m.role === 'user'
                ? 'ml-auto max-w-[85%] rounded-lg bg-indigo-600 px-3 py-2 text-sm text-white'
                : 'mr-auto max-w-[85%] whitespace-pre-wrap rounded-lg bg-white px-3 py-2 text-sm text-slate-800 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-800'
            }
          >
            {m.content}
          </div>
        ))}
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-slate-200 p-3 dark:border-slate-800"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Tulis pertanyaan..."
          disabled={disabled || sending}
          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
        <button
          type="submit"
          disabled={disabled || sending || !input.trim()}
          className="rounded-lg bg-indigo-600 p-2 text-white hover:bg-indigo-700 disabled:opacity-50"
          aria-label="Kirim pesan"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
