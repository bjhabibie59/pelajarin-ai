'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, LayoutGrid, UserRound } from 'lucide-react';
import { cn } from '@/lib/utils';

const tabs = [
  { href: '/', label: 'Beranda', icon: Home },
  { href: '/dashboard', label: 'Materi', icon: LayoutGrid },
  { href: '/auth', label: 'Akun', icon: UserRound },
];

/** Bottom navigation 3 tab, hanya tampil di layar kecil (mobile). */
export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-[rgba(150,185,255,0.45)] bg-[rgba(8,24,56,0.92)] backdrop-blur md:hidden">
      {tabs.map(({ href, label, icon: Icon }) => {
        const active =
          href === '/'
            ? pathname === '/'
            : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              'flex flex-1 flex-col items-center gap-1 py-2.5 text-[10px] font-semibold uppercase tracking-[0.14em]',
              active ? 'text-[#d9a93f]' : 'text-[#a9c0e8]',
            )}
          >
            <Icon className="h-5 w-5" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
