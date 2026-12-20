import { describe, expect, it } from 'vitest';
import { formatFileSize, isPptxFile } from '@/lib/utils';
import { summaryToMarkdown } from '@/components/SummaryViewer/SummaryViewer';
import type { SummaryPayload } from '@/lib/types';

describe('formatFileSize', () => {
  it('formats bytes, KB and MB', () => {
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(2048)).toBe('2.0 KB');
    expect(formatFileSize(5 * 1024 * 1024)).toBe('5.0 MB');
  });
});

describe('isPptxFile', () => {
  const file = (name: string) => new File(['x'], name);

  it('accepts .pptx and .ppt case-insensitively', () => {
    expect(isPptxFile(file('materi.pptx'))).toBe(true);
    expect(isPptxFile(file('MATERI.PPT'))).toBe(true);
  });

  it('rejects other extensions', () => {
    expect(isPptxFile(file('catatan.pdf'))).toBe(false);
    expect(isPptxFile(file('slides.key'))).toBe(false);
  });
});

describe('summaryToMarkdown', () => {
  const summary: SummaryPayload = {
    title: 'Statistika Dasar',
    overview: 'Ringkasan singkat.',
    summary_markdown: '## Topik\n\n- **Mean** adalah rata-rata',
    key_takeaways: [
      { point: 'Mean = rata-rata', slide_ref: 2 },
      { point: 'Median = nilai tengah', slide_ref: 3 },
    ],
  };

  it('includes title, overview, body and cited takeaways', () => {
    const md = summaryToMarkdown(summary);
    expect(md).toContain('# Statistika Dasar');
    expect(md).toContain('Ringkasan singkat.');
    expect(md).toContain('## Topik');
    expect(md).toContain('- Mean = rata-rata [Slide 2]');
    expect(md).toContain('- Median = nilai tengah [Slide 3]');
  });
});
