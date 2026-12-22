'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { GraduationCap, LogOut, UserPlus } from 'lucide-react';
import { ThemeToggle } from '@/components/ThemeToggle/ThemeToggle';
import { useSession } from '@/components/SessionProvider/SessionProvider';
import { cn } from '@/lib/utils';

/**
 * Header global: logo kiri; navigasi (Dashboard, Masuk/Daftar atau Keluar)
 * dan toggle tema terang/gelap di kanan. Status login berasal dari SessionProvider.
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
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-6">
        <Link href="/" className="flex items-center gap-2 font-bold">
          <GraduationCap className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          Pelajarin
        </Link>
        <nav className="flex items-center gap-1">
          <Link
            href="/dashboard"
            className={cn(
              'rounded-lg px-3 py-1.5 text-sm font-medium transition',
              pathname === '/dashboard'
                ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100',
            )}
          >
            Dashboard
          </Link>

          {loading ? (
            <span className="mx-2 h-4 w-24 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
          ) : user ? (
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <LogOut className="h-4 w-4" /> Keluar
            </button>
          ) : (
            <>
              <Link
                href="/auth"
                className={cn(
                  'rounded-lg px-3 py-1.5 text-sm font-medium transition',
                  pathname === '/auth'
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100',
                )}
              >
                Masuk
              </Link>
              <Link
                href="/auth?mode=register"
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-indigo-700"
              >
                <UserPlus className="h-4 w-4" /> Daftar
              </Link>
            </>
          )}

          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
