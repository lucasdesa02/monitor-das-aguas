import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { Suspense } from 'react';
import { Analytics } from '@vercel/analytics/next';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Monitor das Águas — Bacia do Muriaé',
  description: 'Plataforma pública e experimental de monitoramento hidrológico da bacia do Rio Muriaé, com foco em Natividade/RJ.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className="h-full bg-[#f4f7f6]">
      <body className={`${inter.className} h-full flex flex-col bg-[#f4f7f6] text-[#17232b] antialiased`}>
        <Suspense fallback={null}>
          <Header />
        </Suspense>
        <main className="flex-grow">{children}</main>
        <Footer />
        <Analytics />
      </body>
    </html>
  );
}
