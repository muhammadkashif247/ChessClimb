'use client';

import { useSyncExternalStore } from 'react';
import { formatPct } from '@/lib/format';
import { MIN_BLOCK_GAMES, blocks, shiftHours, type Block } from '@/lib/insights-deep';
import type { HourBucket } from '@/lib/types/deep';

const subscribeNone = () => () => {};
const browserOffset = () => -new Date().getTimezoneOffset();

// Win rate by time of day, in the browser's local time. The server renders UTC (offset 0) first.
export function TimeOfDay({ hours }: { hours: HourBucket[] }) {
  const offset = useSyncExternalStore(subscribeNone, browserOffset, () => 0);
  const all = blocks(shiftHours(hours, offset));
  const ranked = all.filter((b): b is Block & { winRate: number } => b.winRate !== null);

  if (ranked.length === 0) {
    return <p className="text-subtle">Not enough games yet. A time of day needs at least {MIN_BLOCK_GAMES} games.</p>;
  }

  const best = ranked.reduce((a, b) => (b.winRate > a.winRate ? b : a));
  const worst = ranked.reduce((a, b) => (b.winRate < a.winRate ? b : a));

  return (
    <div className="flex flex-col gap-4">
      <ul className="grid gap-3 sm:grid-cols-2">
        {all.map((b) => (
          <li key={b.key} className="flex flex-col gap-0.5 rounded-md bg-surface-2 p-3">
            <span className="text-sm text-subtle">{b.label}</span>
            <span className="font-semibold tabular-nums">
              {b.winRate === null ? `Under ${MIN_BLOCK_GAMES} games` : `${formatPct(b.winRate)} wins over ${b.games} games`}
            </span>
          </li>
        ))}
      </ul>
      <p>
        Best: <span className="font-semibold">{best.label}</span>
        {ranked.length > 1 && best.key !== worst.key && (
          <>
            . Worst: <span className="font-semibold">{worst.label}</span>
          </>
        )}
        .
      </p>
    </div>
  );
}
