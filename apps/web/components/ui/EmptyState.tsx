import type { ReactNode } from 'react';

type Props = { title: string; hint?: ReactNode; action?: ReactNode };

// What to show when a list has nothing yet: one line of text, a hint and an optional next step.
export function EmptyState({ title, hint, action }: Props) {
  return (
    <div className="flex flex-col items-start gap-2 py-4">
      <p className="font-semibold text-ink">{title}</p>
      {hint && <p className="text-subtle">{hint}</p>}
      {action}
    </div>
  );
}
