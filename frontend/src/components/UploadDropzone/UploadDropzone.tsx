'use client';

import { useCallback, useRef, useState } from 'react';
import { UploadCloud } from 'lucide-react';
import { cn, isPptxFile, MAX_UPLOAD_BYTES, formatFileSize } from '@/lib/utils';

interface UploadDropzoneProps {
  onUpload?: (file: File) => void | Promise<void>;
  disabled?: boolean;
  className?: string;
}

/**
 * Area drag-and-drop untuk file .pptx/.ppt (maks 20 MB).
 * Validasi klien hanya untuk UX; backend tetap wajib memvalidasi MIME type.
 */
export function UploadDropzone({
  onUpload,
  disabled = false,
  className,
}: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const accept = useCallback(
    async (file: File) => {
      setError(null);
      if (!isPptxFile(file)) {
        setError('Format harus .pptx atau .ppt.');
        return;
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        setError(`Ukuran maksimal 20 MB (file ini ${formatFileSize(file.size)}).`);
        return;
      }
      setSelected(file);
      if (onUpload) {
        setBusy(true);
        try {
          await onUpload(file);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Unggah gagal, coba lagi.');
        } finally {
          setBusy(false);
        }
      }
    },
    [onUpload],
  );

  return (
    <div className={cn('space-y-2', className)}>
      <div
        role="button"
        tabIndex={0}
        aria-disabled={disabled || busy}
        onClick={() => !disabled && !busy && inputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !disabled && !busy) {
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled && !busy) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file && !disabled && !busy) void accept(file);
        }}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-10 text-center transition',
          dragging
            ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950'
            : 'border-slate-300 bg-white hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900',
          (disabled || busy) && 'pointer-events-none opacity-60',
        )}
      >
        <UploadCloud className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
        <p className="font-medium">
          {busy
            ? 'Mengunggah...'
            : 'Tarik file ke sini atau klik untuk memilih'}
        </p>
        <p className="text-sm text-slate-500 dark:text-slate-400">.pptx / .ppt, maks 20 MB, 50 slide</p>
        {selected && (
          <p className="text-sm font-medium text-indigo-700 dark:text-indigo-400">
            {selected.name} ({formatFileSize(selected.size)})
          </p>
        )}
        <input
          ref={inputRef}
          type="file"
          accept=".pptx,.ppt"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void accept(file);
            e.target.value = '';
          }}
        />
      </div>
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}
