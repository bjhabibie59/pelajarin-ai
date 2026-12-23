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
        <p className="bp-label">edu-habibie</p>
        <h1 className="text-2xl font-bold uppercase tracking-[0.12em]">
          {isLogin ? 'Masuk ke Akun' : 'Daftar Akun'}
        </h1>
        <p className="bp-muted text-sm">
          Riwayat ringkasan dan chat AI Tutor tersimpan otomatis.
        </p>
      </header>

      <form onSubmit={handleSubmit} className="bp-card-solid space-y-3 p-6">
        {!isLogin && (
          <label className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#a9c0e8]">
            Nama
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama lengkap"
              className="bp-input mt-1"
            />
          </label>
        )}
        <label className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#a9c0e8]">
          Email
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nama@kampus.ac.id"
            className="bp-input mt-1"
          />
        </label>
        <label className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#a9c0e8]">
          Password
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={isLogin ? undefined : 'Minimal 8 karakter'}
            className="bp-input mt-1"
          />
        </label>

        {error && (
          <p className="border border-[rgba(255,120,120,0.5)] bg-[rgba(255,60,60,0.12)] px-3 py-2 text-sm">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="bp-btn inline-flex w-full items-center justify-center gap-2 disabled:opacity-60"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {loading ? 'Memproses...' : isLogin ? 'Masuk' : 'Daftar'}
        </button>
      </form>

      <p className="bp-muted text-center text-sm">
        {isLogin ? 'Belum punya akun?' : 'Sudah punya akun?'}{' '}
        <button
          type="button"
          onClick={toggleMode}
          className="font-semibold text-[#d9a93f] hover:underline"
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
