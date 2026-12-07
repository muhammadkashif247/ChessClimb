import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { InstallButton } from '@/components/InstallButton';
import { SwRegister } from '@/components/SwRegister';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'ChessClimb', template: '%s · ChessClimb' },
  description: 'A free, ad-free chess training app that turns your chess.com games into a rating ladder.',
  applicationName: 'ChessClimb',
};

export const viewport: Viewport = {
  themeColor: '#111418',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh antialiased">
        {children}
        <InstallButton />
        <SwRegister />
      </body>
    </html>
  );
}
