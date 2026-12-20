import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SummaryViewer } from '@/components/SummaryViewer/SummaryViewer';
import type { SummaryPayload } from '@/lib/types';

const summary: SummaryPayload = {
  title: 'Statistika Dasar',
  overview: 'Gambaran umum materi.',
  summary_markdown: '## Ukuran Pemusatan\n\n- **Mean**: rata-rata\n- Median: nilai tengah',
  key_takeaways: [
    { point: 'Mean peka outlier', slide_ref: 2 },
    { point: 'Median lebih robust', slide_ref: 4 },
  ],
};

describe('SummaryViewer', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders title, overview, markdown and takeaways', () => {
    render(<SummaryViewer summary={summary} />);
    expect(screen.getByRole('heading', { name: 'Statistika Dasar' })).toBeInTheDocument();
    expect(screen.getByText('Gambaran umum materi.')).toBeInTheDocument();
    // Markdown heading is parsed into a real heading, not shown as raw "##"
    expect(
      screen.getByRole('heading', { name: 'Ukuran Pemusatan', level: 2 }),
    ).toBeInTheDocument();
    expect(screen.getByText('Mean')).toBeInTheDocument();
    expect(screen.getByText('[Slide 2]')).toBeInTheDocument();
    expect(screen.getByText('[Slide 4]')).toBeInTheDocument();
  });

  it('does not render raw HTML embedded in the markdown (XSS-safe)', () => {
    render(
      <SummaryViewer
        summary={{
          ...summary,
          summary_markdown: '<img src=x onerror="alert(1)" />teks aman',
        }}
      />,
    );
    expect(document.querySelector('img[src="x"]')).toBeNull();
    expect(screen.getByText(/teks aman/)).toBeInTheDocument();
  });

  it('copies the full markdown to the clipboard', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    render(<SummaryViewer summary={summary} />);
    await user.click(screen.getByRole('button', { name: 'Salin ringkasan Markdown' }));

    expect(writeText).toHaveBeenCalledTimes(1);
    const copied = writeText.mock.calls[0][0] as string;
    expect(copied).toContain('# Statistika Dasar');
    expect(copied).toContain('- Mean peka outlier [Slide 2]');
    expect(await screen.findByText('Tersalin')).toBeInTheDocument();
  });

  it('downloads the markdown as a .md file', async () => {
    const user = userEvent.setup();
    let downloadedName = '';
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloadedName = this.download;
    });
    const createObjectURL = vi.fn(() => 'blob:mock');
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });

    render(<SummaryViewer summary={summary} />);
    await user.click(screen.getByRole('button', { name: 'Unduh ringkasan Markdown' }));

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(downloadedName).toBe('Statistika Dasar.md');
  });
});
