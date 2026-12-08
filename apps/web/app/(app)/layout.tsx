import type { ReactNode } from 'react';
import { AnalysisPill } from '@/components/AnalysisPill';
import { NavBar } from '@/components/NavBar';
import { SiteFooter } from '@/components/SiteFooter';
import { RunnerMount } from '@/lib/runner/RunnerMount';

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
      <RunnerMount />
      <main id="main" className="mx-auto w-full max-w-[1100px] px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pt-8 lg:pr-8 lg:pb-10 lg:pl-60">
        <div className="flex justify-end empty:hidden">
          <AnalysisPill />
        </div>
        {children}
        <SiteFooter />
      </main>
    </div>
  );
}
