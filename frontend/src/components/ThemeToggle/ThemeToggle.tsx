'use client';

import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

const STORAGE_KEY = 'theme';

/**
 * Toggle tema terang/gelap.
 *
 * Default mengikuti tema sistem (prefers-color-scheme); pilihan manual
 * disimpan di localStorage dan dipasang lebih awal oleh skrip di layout
 * agar tidak ada kedipan tema saat halaman dimuat.
 */
export function ThemeToggle() {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
  }, []);

  function toggle() {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle('dark', next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? 'dark' : 'light');
    } catch {
      /* localStorage bisa diblokir browser; tema tetap berlaku di sesi ini */
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? 'Gunakan tema terang' : 'Gunakan tema gelap'}
      className="inline-flex items-center rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
    >
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}
