import type { ReactNode } from 'react';

type Props = { label: string; value: ReactNode; hint?: ReactNode };

// One number with a small label above it.
export function Stat({ label, value, hint }: Props) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <p className="truncate text-sm text-subtle" title={label}>
        {label}
      </p>
      <p className="text-2xl font-semibold tabular-nums text-ink">{value}</p>
      {hint && <p className="break-words text-sm text-faint">{hint}</p>}
    </div>
  );
}
