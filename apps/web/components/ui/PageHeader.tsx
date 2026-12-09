import type { ReactNode } from 'react';

type Props = { title: string; subtitle?: ReactNode; action?: ReactNode };

// One title and one plain subtitle line. An optional action sits to the right on wide screens.
export function PageHeader({ title, subtitle, action }: Props) {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-h1 text-ink">{title}</h1>
        {subtitle && <p className="text-subtle">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}
