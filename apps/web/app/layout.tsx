import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import type { ReactNode } from 'react';
import { InstallButton } from '@/components/InstallButton';
import { SwRegister } from '@/components/SwRegister';
import './globals.css';

const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' });

export const metadata: Metadata = {
  title: { default: 'ChessClimb', template: '%s · ChessClimb' },
  description: 'A free, ad-free chess training app that turns your chess.com games into a plan to raise your rating.',
  applicationName: 'ChessClimb',
};

export const viewport: Viewport = {
  viewportFit: 'cover',
  themeColor: '#F8FAFC',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-dvh antialiased">
        {children}
        <InstallButton />
        <SwRegister />
      </body>
    </html>
  );
}
