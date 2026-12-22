'use client';

import { FormEvent, Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/components/SessionProvider/SessionProvider';

/**
 * Masuk / daftar dalam satu halaman. Mode awal mengikuti ?mode=register
 * (dipakai tombol "Daftar" di header), default masuk.
 */
function AuthForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refresh } = useSession();
  const [isLogin, setIsLogin] = useState(searchParams.get('mode') !== 'register');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      // Cookie sesi httpOnly di-set oleh backend; tidak ada yang disimpan di JS.
      if (isLogin) {
        await api.login({ email, password });
      } else {
        await api.register({ email, password, name });
      }
      await refresh();
      router.push('/dashboard');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Autentikasi gagal. Coba lagi.',
      );
    } finally {
      setLoading(false);
    }
  }

  function toggleMode() {
    setIsLogin((v) => !v);
    setError(null);
  }

  return (
    <main className="mx-auto flex min-h-[calc(100vh-3.5rem)] max-w-sm flex-col justify-center gap-6 px-6 py-10">
      <header className="space-y-1 text-center">
        <h1 className="text-2xl font-bold">
          {isLogin ? 'Masuk ke Pelajarin' : 'Daftar akun Pelajarin'}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Riwayat ringkasan dan chat AI Tutor tersimpan otomatis.
        </p>
      </header>

      <form
        onSubmit={handleSubmit}
        className="space-y-3 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
      >
        {!isLogin && (
          <label className="block text-sm font-medium">
            Nama
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama lengkap"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </label>
        )}
        <label className="block text-sm font-medium">
          Email
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nama@kampus.ac.id"
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </label>
        <label className="block text-sm font-medium">
          Password
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={isLogin ? undefined : 'Minimal 8 karakter'}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </label>

        {error && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 py-2 font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {loading ? 'Memproses...' : isLogin ? 'Masuk' : 'Daftar'}
        </button>
      </form>

      <p className="text-center text-sm text-slate-600 dark:text-slate-400">
        {isLogin ? 'Belum punya akun?' : 'Sudah punya akun?'}{' '}
        <button
          type="button"
          onClick={toggleMode}
          className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
        >
          {isLogin ? 'Daftar' : 'Masuk'}
        </button>
      </p>
    </main>
  );
}

export default function AuthPage() {
  // useSearchParams butuh Suspense boundary saat prerender.
  return (
    <Suspense>
      <AuthForm />
    </Suspense>
  );
}
