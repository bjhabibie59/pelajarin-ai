import { clsx, type ClassValue } from 'clsx';

/** Gabungkan className kondisional dengan aman. */
export function cn(...inputs: ClassValue[]): string {
  return clsx(inputs);
}

/** Format tanggal ISO ke tanggal lokal ringkas (id-ID). */
export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}

/** Format ukuran file (byte) ke string yang mudah dibaca. */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Validasi cepat file presentasi sebelum dikirim ke backend. */
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB

export function isPptxFile(file: File): boolean {
  const name = file.name.toLowerCase();
  return name.endsWith('.pptx') || name.endsWith('.ppt');
}
