import { Suspense } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import WorkspacePage from '@/app/workspace/[id]/page';
import { SessionProvider } from '@/components/SessionProvider/SessionProvider';
import { api } from '@/lib/api';

const replace = vi.fn();
const push = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push }),
  usePathname: () => '/workspace/m1',
}));

vi.mock('@/lib/api', () => ({
  api: {
    me: vi.fn(),
    getMaterial: vi.fn(),
    listChat: vi.fn(),
    getConfig: vi.fn(),
    sendChat: vi.fn(),
    retrySummary: vi.fn(),
    logout: vi.fn(),
  },
}));

const user = {
  id: 'u1',
  email: 'a@example.com',
  name: 'A',
  plan_type: 'free' as const,
  daily_upload_count: 0,
  last_upload_date: null,
  created_at: '2026-01-01T00:00:00Z',
};

// "params" adalah Promise: use(params) mensuspend render satu kali, jadi
// render dibungkus act async agar resolusi promise-nya ikut ter-flush.
const params = Promise.resolve({ id: 'm1' });

async function renderPage() {
  await act(async () => {
    render(
      <Suspense fallback={null}>
        <SessionProvider>
          <WorkspacePage params={params} />
        </SessionProvider>
      </Suspense>,
    );
  });
}

describe('WorkspacePage auth guard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.getMaterial).mockResolvedValue({
      id: 'm1',
      user_id: 'u1',
      title: 'Statistika',
      file_url: 'mem://m1',
      slide_count: 2,
      summary_payload: null,
      created_at: '2026-01-01T00:00:00Z',
    });
    vi.mocked(api.listChat).mockResolvedValue([]);
    vi.mocked(api.getConfig).mockResolvedValue({
      free_tutor_messages: 10,
      free_daily_uploads: 3,
      free_max_slides: 30,
      max_slides: 50,
      max_upload_mb: 20,
    });
  });

  it('redirects to /auth when there is no session', async () => {
    vi.mocked(api.me).mockRejectedValue(new Error('Token tidak valid'));
    await renderPage();
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/auth'));
  });

  it('renders the workspace when logged in', async () => {
    vi.mocked(api.me).mockResolvedValue(user);
    await renderPage();
    expect(await screen.findByText(/Statistika/)).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});
