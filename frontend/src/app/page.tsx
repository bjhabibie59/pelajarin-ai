'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, History, Loader2 } from 'lucide-react';
import { UploadDropzone } from '@/components/UploadDropzone/UploadDropzone';
import { api } from '@/lib/api';

export default function HomePage() {
  const router = useRouter();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleUpload(file: File) {
    setUploading(true);
    setError(null);
    try {
      const material = await api.uploadMaterial(file);
      router.push(`/workspace/${material.id}`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unggah gagal. Pastikan file .pptx valid lalu coba lagi.',
      );
      setUploading(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-[calc(100vh-3.5rem)] max-w-2xl flex-col justify-center gap-8 px-6 py-16">
      <header className="space-y-2 text-center">
        <h1 className="text-3xl font-bold sm:text-4xl">Unggah Presentasi</h1>
        <p className="text-slate-600">
          File <span className="font-mono">.pptx</span> /{' '}
          <span className="font-mono">.ppt</span> akan diubah menjadi ringkasan
          terstruktur dengan sitasi slide dan AI Tutor kontekstual.
        </p>
      </header>

      <UploadDropzone onUpload={handleUpload} disabled={uploading} />

      {uploading && (
        <p className="flex items-center justify-center gap-2 text-sm text-indigo-700">
          <Loader2 className="h-4 w-4 animate-spin" />
          Menganalisis slide dan menyusun ringkasan... jangan tutup halaman ini.
        </p>
      )}

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-center text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="flex justify-center">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
        >
          <History className="h-4 w-4" /> Lihat riwayat di Dashboard{' '}
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </main>
  );
}
