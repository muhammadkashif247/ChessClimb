import { formatMmSs, formatPct } from '@/lib/format';
import type { AllGames } from '@/lib/types';

// Clock and resignation habits. Every value can be null until there are enough games.
export function ClockHabits({ all }: { all: AllGames }) {
  const { after_loss_10min: afterLoss } = all;
  const rows: [string, string][] = [
    [
      'Typical resignation',
      all.resign_move_median === null ? 'Not enough games yet' : `Around move ${all.resign_move_median}`,
    ],
    ['Time left on the clock when you lose (median)', formatMmSs(all.loss_clock_left_median_s)],
    [
      'Win rate in the 10 minutes after a loss',
      afterLoss.win_rate === null || afterLoss.games === 0
        ? 'Not enough games yet'
        : `${formatPct(afterLoss.win_rate)} over ${afterLoss.games} games`,
    ],
  ];

  return (
    <dl className="flex flex-col gap-3">
      {rows.map(([term, value]) => (
        <div key={term} className="flex flex-col gap-0.5">
          <dt className="text-sm text-subtle">{term}</dt>
          <dd className="font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
