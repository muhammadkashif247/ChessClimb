import { ProgressBar } from '@/components/ProgressBar';
import { lossMethodLabel } from '@/lib/labels';
import { clampPct } from '@/lib/progress';

// Bars show each way a game was lost, as a share of all losses.
export function LossMethods({ methods }: { methods: Record<string, number> }) {
  const entries = Object.entries(methods).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((sum, [, count]) => sum + count, 0);
  if (total === 0) return <p className="text-subtle">No losses yet.</p>;

  return (
    <ul className="flex flex-col gap-3">
      {entries.map(([code, count]) => {
        const label = lossMethodLabel(code);
        const share = Math.round(clampPct(count, total));
        return (
          <li key={code} className="flex flex-col gap-1">
            <div className="flex justify-between gap-3 text-sm">
              <span>{label}</span>
              <span className="tabular-nums text-subtle">
                {count} ({share}%)
              </span>
            </div>
            <ProgressBar percent={share} label={`${label}: ${count} losses`} />
          </li>
        );
      })}
    </ul>
  );
}
