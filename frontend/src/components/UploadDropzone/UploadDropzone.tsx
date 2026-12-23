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
          'bp-card flex cursor-pointer flex-col items-center justify-center gap-2 p-10 text-center transition',
          dragging
            ? 'border-[#d9a93f] bg-[rgba(217,169,63,0.12)]'
            : 'hover:border-[#d9a93f]',
          (disabled || busy) && 'pointer-events-none opacity-60',
        )}
      >
        <UploadCloud className="h-8 w-8 text-[#d9a93f]" />
        <p className="font-semibold uppercase tracking-[0.1em]">
          {busy
            ? 'Mengunggah...'
            : 'Tarik file ke sini atau klik untuk memilih'}
        </p>
        <p className="bp-muted text-xs uppercase tracking-[0.1em]">.pptx / .ppt, maks 20 MB, 50 slide</p>
        {selected && (
          <p className="bp-label">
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
      {error && <p className="text-sm text-[#ffb4a8]">{error}</p>}
    </div>
  );
}
