import type { ReactNode } from 'react';
import { SiteFooter } from '@/components/SiteFooter';

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <main id="main" className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-5 py-10">
      {children}
      <SiteFooter />
    </main>
  );
}
