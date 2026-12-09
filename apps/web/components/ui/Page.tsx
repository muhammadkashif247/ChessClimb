import type { ReactNode } from 'react';
import { cx } from './cx';

// The outer wrapper of every page: one column with even space between its sections.
export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('flex flex-col gap-6', className)}>{children}</div>;
}
