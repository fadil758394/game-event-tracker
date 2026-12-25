import type { Metadata, Viewport } from 'next';
import { JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import { PwaRegister } from '@/components/PwaRegister';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  applicationName: 'Game Event Calendar',
  title: 'Game Event Calendar & Priority Tracker',
  description:
    'Pantau jadwal event dan countdown prioritas WIB untuk Genshin Impact, Honkai: Star Rail, Arknights: Endfield, dan Silver Palace.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Game Events',
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [
      {
        url: '/icons/apple-touch-icon.png',
        sizes: '180x180',
        type: 'image/png',
      },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: '#090b10',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`dark ${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-[#090b10] font-sans text-slate-100 antialiased selection:bg-sky-500/30 selection:text-sky-100">
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
