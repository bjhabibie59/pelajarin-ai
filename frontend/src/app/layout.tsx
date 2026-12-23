import type { Metadata } from 'next';
import './globals.css';
import { Header } from '@/components/Header';
import { BottomNav } from '@/components/BottomNav/BottomNav';
import { SessionProvider } from '@/components/SessionProvider/SessionProvider';

export const metadata: Metadata = {
  title: 'edu-habibie: PPT to Summary & AI Tutor',
  description:
    'Ubah presentasi .pptx menjadi ringkasan terstruktur dan ruang tanya jawab AI Tutor kontekstual.',
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body className="bp-grid-bg min-h-screen pb-16 text-white antialiased md:pb-0">
        <SessionProvider>
          <Header />
          {children}
          <BottomNav />
        </SessionProvider>
      </body>
    </html>
  );
}
