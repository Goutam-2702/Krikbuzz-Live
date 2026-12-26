import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/hooks/useAuth';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { PwaRegistrar } from '@/components/PwaRegistrar';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Krikbuzz Live — Editorial Cricket Match Centre',
  description:
    'A live cricket match centre with AI commentary, ball-by-ball telemetry, and fan predictions.',
  manifest: '/manifest.webmanifest',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="font-sans bg-pitch-bg text-pitch-text antialiased flex min-h-screen flex-col overflow-x-hidden">
        <PwaRegistrar />
        <AuthProvider>
          <Navbar />
          <main className="flex-1 min-w-0">{children}</main>
          <Footer />
        </AuthProvider>
      </body>
    </html>
  );
}
