import type { Metadata } from 'next';
import './globals.css';
import { Header } from '@/components/Header';

export const metadata: Metadata = {
  title: 'Pelajarin: PPT to Summary & AI Tutor',
  description:
    'Ubah presentasi .pptx menjadi ringkasan terstruktur dan ruang tanya jawab AI Tutor kontekstual.',
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <Header />
        {children}
      </body>
    </html>
  );
}
