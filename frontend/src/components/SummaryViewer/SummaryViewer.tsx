'use client';

import { useState } from 'react';
import Markdown from 'react-markdown';
import { Check, Copy, Download, Lightbulb, ListChecks } from 'lucide-react';
import type { SummaryPayload } from '@/lib/types';

interface SummaryViewerProps {
  summary: SummaryPayload;
  className?: string;
}

/** Ringkasan sebagai teks Markdown lengkap (dipakai tombol salin/unduh). */
export function summaryToMarkdown(summary: SummaryPayload): string {
  const takeaways = summary.key_takeaways
    .map((t) => `- ${t.point} [Slide ${t.slide_ref}]`)
    .join('\n');
  return [
    `# ${summary.title}`,
    '',
    summary.overview,
    '',
    summary.summary_markdown,
    '',
    '## Key takeaways',
    '',
    takeaways,
  ].join('\n');
}

/**
 * Render ringkasan terstruktur dari backend (SummaryPayload).
 * summary_markdown dirender sebagai Markdown (react-markdown tidak menjalankan
 * HTML mentah secara default, jadi aman dari XSS), plus aksi salin/unduh.
 */
export function SummaryViewer({ summary, className }: SummaryViewerProps) {
  const [copied, setCopied] = useState(false);
  const markdown = summaryToMarkdown(summary);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard bisa diblokir browser; abaikan diam-diam */
    }
  }

  function handleDownload() {
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${summary.title.replace(/[^\w\s-]/g, '').trim() || 'ringkasan'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <article className={className}>
      <header className="space-y-2 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-2xl font-bold">{summary.title}</h1>
          <div className="flex shrink-0 gap-1.5">
            <button
              type="button"
              onClick={() => void handleCopy()}
              aria-label="Salin ringkasan Markdown"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-green-600 dark:text-green-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? 'Tersalin' : 'Salin'}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              aria-label="Unduh ringkasan Markdown"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" /> Unduh
            </button>
          </div>
        </div>
        <p className="text-slate-600 dark:text-slate-400">{summary.overview}</p>
      </header>

      <section className="prose prose-slate mt-6 max-w-none text-sm leading-7 dark:prose-invert">
        <Markdown>{summary.summary_markdown}</Markdown>
      </section>

      <section className="mt-8">
        <h2 className="mb-3 flex items-center gap-2 font-semibold">
          <Lightbulb className="h-5 w-5 text-amber-500" /> Key takeaways
        </h2>
        <ul className="space-y-2">
          {summary.key_takeaways.map((item) => (
            <li
              key={`${item.slide_ref}-${item.point}`}
              className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
            >
              <ListChecks className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
              <span>
                {item.point}{' '}
                <span className="ml-1 rounded bg-indigo-50 px-1.5 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                  [Slide {item.slide_ref}]
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </article>
  );
}
