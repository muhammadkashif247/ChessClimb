import { Badge, ListRow } from '@/components/ui';
import type { BadgeTone } from '@/components/ui/Badge';
import type { Habit, HabitTag, WeaknessKey } from '@/lib/types';

// Plain labels for the habit tags (spec 16 §2.4).
export const HABIT_LABELS: Record<HabitTag, string> = {
  hung_piece: 'Left a piece unprotected',
  opening_error: 'Opening mistake',
  fast_blunder: 'Rushed into a big mistake',
  missed_tactic: 'Missed a winning move',
  missed_mate: 'Missed a mate',
  failed_conversion: "Didn't finish a winning game",
  unused_clock_loss: 'Lost with time left on the clock',
  early_resign: 'Resigned too early',
};

// The weakness each habit belongs to, so Progress does not show the same topic twice.
export const HABIT_WEAKNESS: Record<HabitTag, WeaknessKey> = {
  hung_piece: 'piece_safety',
  opening_error: 'opening',
  fast_blunder: 'time_use',
  missed_tactic: 'tactics_vision',
  missed_mate: 'tactics_vision',
  failed_conversion: 'conversion',
  unused_clock_loss: 'time_use',
  early_resign: 'resigning',
};

// `recent` and `prior` are fractions (0 to 1). Changes within 5 points count as the same.
const DEAD_BAND = 0.05;

export type HabitTrend = 'Fewer lately' | 'More lately' | 'Same';

export function habitTrend(h: Pick<Habit, 'recent' | 'prior'>): HabitTrend {
  const delta = h.recent - h.prior;
  if (Math.abs(delta) <= DEAD_BAND) return 'Same';
  return delta < 0 ? 'Fewer lately' : 'More lately';
}

// These habits are mistakes, so fewer is good (accent) and more is a warning.
const TREND_TONE: Record<HabitTrend, BadgeTone> = {
  'Fewer lately': 'accent',
  'More lately': 'warn',
  Same: 'neutral',
};

export const percent = (fraction: number): string => `${Math.round(fraction * 100)}%`;

// "Hung a piece: 31% of recent games, was 42%" (Today, spec 16 §3.5).
export function habitSummary(h: Habit): string {
  return `${HABIT_LABELS[h.tag]}: ${percent(h.recent)} of recent games, was ${percent(h.prior)}`;
}

// The habit rows only. The caller wraps them in the "Your top habits" section.
export function HabitsCard({ items }: { items: Habit[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="flex flex-col divide-y divide-line">
      {items.map((h) => {
        const trend = habitTrend(h);
        return (
          <li key={h.tag}>
            <ListRow
              href={h.practice}
              title={HABIT_LABELS[h.tag]}
              meta={`${h.games} of your last 100 games`}
              trailing={<Badge tone={TREND_TONE[trend]}>{trend}</Badge>}
            />
          </li>
        );
      })}
    </ul>
  );
}
