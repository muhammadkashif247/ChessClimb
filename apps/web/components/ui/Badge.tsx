import type { ReactNode } from 'react';
import { cx } from './cx';

export type BadgeTone = 'neutral' | 'accent' | 'danger' | 'warn';

const TONE: Record<BadgeTone, string> = {
  neutral: 'bg-surface-2 text-subtle',
  accent: 'bg-accent-soft text-accent',
  danger: 'bg-danger-soft text-danger',
  warn: 'bg-surface-2 text-warn',
};

// A small text tag. Use sparingly: one per item at most.
export function Badge({ tone = 'neutral', children }: { tone?: BadgeTone; children: ReactNode }) {
  return <span className={cx('inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium', TONE[tone])}>{children}</span>;
}
