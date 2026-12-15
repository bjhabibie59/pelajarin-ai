import { Lightbulb, ListChecks } from 'lucide-react';
import type { SummaryPayload } from '@/lib/types';

interface SummaryViewerProps {
  summary: SummaryPayload;
  className?: string;
}

/**
 * Render ringkasan terstruktur dari backend (SummaryPayload).
 * summary_markdown ditampilkan sebagai teks pra-format agar aman tanpa parser tambahan.
 */
export function SummaryViewer({ summary, className }: SummaryViewerProps) {
  return (
    <article className={className}>
      <header className="space-y-2 border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-bold">{summary.title}</h1>
        <p className="text-slate-600">{summary.overview}</p>
      </header>

      <section className="prose prose-slate mt-6 max-w-none whitespace-pre-wrap text-sm leading-7">
        {summary.summary_markdown}
      </section>

      <section className="mt-8">
        <h2 className="mb-3 flex items-center gap-2 font-semibold">
          <Lightbulb className="h-5 w-5 text-amber-500" /> Key takeaways
        </h2>
        <ul className="space-y-2">
          {summary.key_takeaways.map((item) => (
            <li
              key={`${item.slide_ref}-${item.point}`}
              className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white p-3"
            >
              <ListChecks className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
              <span>
                {item.point}{' '}
                <span className="ml-1 rounded bg-indigo-50 px-1.5 py-0.5 text-xs font-medium text-indigo-700">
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
