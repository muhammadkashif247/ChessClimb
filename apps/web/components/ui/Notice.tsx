import type { ReactNode } from 'react';
import { cx } from './cx';

export type NoticeTone = 'error' | 'info' | 'success';

const TONE: Record<NoticeTone, string> = {
  error: 'border-danger bg-danger-soft',
  info: 'border-line bg-surface-2',
  success: 'border-accent bg-accent-soft',
};

// A message box. Errors are announced at once (role alert); other notices are polite status.
export function Notice({ tone, children, action }: { tone: NoticeTone; children: ReactNode; action?: ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cx('flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-ink', TONE[tone])}
    >
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  );
}
