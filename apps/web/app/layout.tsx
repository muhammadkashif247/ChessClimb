import type { Metadata, Viewport } from 'next';
import { Inter, Space_Grotesk } from 'next/font/google';
import type { ReactNode } from 'react';
import { InstallButton } from '@/components/InstallButton';
import { SwRegister } from '@/components/SwRegister';
import './globals.css';

const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' });
const spaceGrotesk = Space_Grotesk({ subsets: ['latin'], display: 'swap', variable: '--font-space-grotesk' });

export const metadata: Metadata = {
  title: { default: 'ChessClimb', template: '%s · ChessClimb' },
  description: 'A free, ad-free chess training app that turns your chess.com games into a rating ladder.',
  applicationName: 'ChessClimb',
};

export const viewport: Viewport = {
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#0e1116' },
    { media: '(prefers-color-scheme: light)', color: '#f6f5f1' },
  ],
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${spaceGrotesk.variable}`}>
      <body className="min-h-dvh antialiased">
        {children}
        <InstallButton />
        <SwRegister />
      </body>
    </html>
  );
}
