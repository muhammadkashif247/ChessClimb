import Link from 'next/link';
import type { Habit, HabitTag } from '@/lib/types';

// Plain labels for the habit tags (spec 16 §2.4).
export const HABIT_LABELS: Record<HabitTag, string> = {
  hung_piece: 'Hung a piece',
  opening_error: 'Opening slip',
  fast_blunder: 'Blundered fast',
  missed_tactic: 'Missed a tactic',
  missed_mate: 'Missed a mate',
  failed_conversion: 'Let a win slip',
  unused_clock_loss: 'Lost with time left',
  early_resign: 'Resigned too early',
};

// `recent` and `prior` are fractions (0 to 1). Changes within 5 points count as the same.
const DEAD_BAND = 0.05;

export type HabitTrend = 'Fewer lately' | 'More lately' | 'Same';

export function habitTrend(h: Pick<Habit, 'recent' | 'prior'>): HabitTrend {
  const delta = h.recent - h.prior;
  if (Math.abs(delta) <= DEAD_BAND) return 'Same';
  return delta < 0 ? 'Fewer lately' : 'More lately';
}

export const percent = (fraction: number): string => `${Math.round(fraction * 100)}%`;

// "Hung a piece: 31% of recent games, was 42%" (Today, spec 16 §3.5).
export function habitSummary(h: Habit): string {
  return `${HABIT_LABELS[h.tag]}: ${percent(h.recent)} of recent games, was ${percent(h.prior)}`;
}

export function HabitsCard({ items }: { items: Habit[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="habits-title" className="card flex flex-col gap-4">
      <h2 id="habits-title" className="text-h2">
        Your top habits
      </h2>
      <ul className="flex flex-col divide-y divide-line">
        {items.map((h) => (
          <li key={h.tag} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-col gap-1">
              <p className="font-semibold">
                {HABIT_LABELS[h.tag]} <span className="font-normal text-subtle">· {h.games} of your last 100 games</span>
              </p>
              <p className="text-sm text-subtle">{habitTrend(h)}</p>
            </div>
            <Link href={h.practice} className="inline-flex min-h-11 w-fit items-center font-semibold text-accent underline underline-offset-4">
              Practise this
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
