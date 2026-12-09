import { useId, type ReactNode } from 'react';
import { cx } from './cx';

type Props = {
  title?: string;
  action?: ReactNode;
  tone?: 'default' | 'muted';
  children: ReactNode;
};

// A titled block on a card. The muted tone sits on the page background tint instead of white.
export function Section({ title, action, tone = 'default', children }: Props) {
  const titleId = useId();
  return (
    <section aria-labelledby={title ? titleId : undefined} className={cx('card flex flex-col gap-4', tone === 'muted' && 'bg-surface-2')}>
      {(title || action) && (
        <div className="flex items-center justify-between gap-3">
          {title && (
            <h2 id={titleId} className="text-h2 text-ink">
              {title}
            </h2>
          )}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
