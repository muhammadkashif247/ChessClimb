import type { ReactNode } from 'react';
import { NavBar } from '@/components/NavBar';

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded focus:bg-surface focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <NavBar />
      <main id="main" className="mx-auto w-full max-w-[1100px] px-4 pt-6 pb-24 lg:pt-8 lg:pr-8 lg:pb-10 lg:pl-60">
        {children}
      </main>
    </div>
  );
}
