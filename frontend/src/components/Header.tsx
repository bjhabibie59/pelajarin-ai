'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { GraduationCap, LogOut, UserPlus } from 'lucide-react';
import { useSession } from '@/components/SessionProvider/SessionProvider';
import { cn } from '@/lib/utils';

/**
 * Header global: logo kiri; navigasi (Dashboard, Masuk/Daftar atau Keluar)
 * di kanan. Status login berasal dari SessionProvider.
 */
export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout } = useSession();

  async function handleLogout() {
    await logout();
    router.push('/auth');
  }

  return (
    <header className="sticky top-0 z-40 border-b border-dashed border-[rgba(150,185,255,0.45)] bg-[rgba(8,24,56,0.85)] backdrop-blur">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-6">
        <Link
          href="/"
          className="flex items-center gap-2 font-bold uppercase tracking-[0.16em]"
        >
          <GraduationCap className="h-5 w-5 text-[#d9a93f]" />
          edu-habibie
        </Link>
        <nav className="flex items-center gap-1">
          <Link
            href="/dashboard"
            className={cn(
              'px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.12em] transition',
              pathname === '/dashboard'
                ? 'bg-[rgba(217,169,63,0.12)] text-[#d9a93f]'
                : 'text-[#a9c0e8] hover:text-white',
            )}
          >
            Dashboard
          </Link>

          {loading ? (
            <span className="mx-2 h-4 w-24 animate-pulse rounded bg-[rgba(150,185,255,0.3)]" />
          ) : user ? (
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#a9c0e8] transition hover:text-[#d9a93f]"
            >
              <LogOut className="h-4 w-4" /> Keluar
            </button>
          ) : (
            <>
              <Link
                href="/auth"
                className={cn(
                  'px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.12em] transition',
                  pathname === '/auth'
                    ? 'bg-[rgba(217,169,63,0.12)] text-[#d9a93f]'
                    : 'text-[#a9c0e8] hover:text-white',
                )}
              >
                Masuk
              </Link>
              <Link
                href="/auth?mode=register"
                className="bp-btn inline-flex items-center gap-1.5"
              >
                <UserPlus className="h-4 w-4" /> Daftar
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
