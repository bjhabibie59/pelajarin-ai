import type { Metadata } from 'next';
import './globals.css';
import { Header } from '@/components/Header';
import { SessionProvider } from '@/components/SessionProvider/SessionProvider';

export const metadata: Metadata = {
  title: 'Pelajarin: PPT to Summary & AI Tutor',
  description:
    'Ubah presentasi .pptx menjadi ringkasan terstruktur dan ruang tanya jawab AI Tutor kontekstual.',
};

/**
 * Dipasang sebelum React hydrate: baca pilihan tema tersimpan, atau ikuti
 * tema sistem. Mencegah kedipan tema terang saat halaman dibuka di mode gelap.
 */
const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('theme');var d=t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased dark:bg-slate-950 dark:text-slate-100">
        <SessionProvider>
          <Header />
          {children}
        </SessionProvider>
      </body>
    </html>
  );
}
