import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import DashboardPage from '@/app/dashboard/page';
import { api } from '@/lib/api';
import { SessionProvider } from '@/components/SessionProvider/SessionProvider';

const replace = vi.fn();
const push = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push }),
  usePathname: () => '/dashboard',
}));

vi.mock('@/lib/api', () => ({
  api: {
    me: vi.fn(),
    listMaterials: vi.fn(),
    getConfig: vi.fn(),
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

describe('DashboardPage auth guard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.listMaterials).mockResolvedValue([]);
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
    render(<SessionProvider><DashboardPage /></SessionProvider>);
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith('/auth'));
    expect(api.listMaterials).not.toHaveBeenCalled();
  });

  it('loads materials and shows config-driven quota when logged in', async () => {
    vi.mocked(api.me).mockResolvedValue(user);
    render(<SessionProvider><DashboardPage /></SessionProvider>);
    expect(
      await screen.findByRole('heading', { name: /Dashboard/i }),
    ).toBeInTheDocument();
    await vi.waitFor(() => expect(api.listMaterials).toHaveBeenCalled());
    expect(await screen.findByText(/Free tier: 3 file\/hari/)).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});
