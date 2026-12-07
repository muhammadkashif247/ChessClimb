import { ProgressBar } from '@/components/ProgressBar';
import { WEAKNESS_LABELS } from '@/lib/labels';
import { clampPct } from '@/lib/progress';
import type { Weakness, WeaknessKey, WeaknessMetrics } from '@/lib/types';

type Item = Weakness['top'][number];
type Row = { metric: keyof WeaknessMetrics; label: string; format: (value: number) => string };

const perGame = (v: number) => v.toFixed(1);
const percent = (v: number) => `${Math.round(v * 100)}%`;
const seconds = (v: number) => `${v.toFixed(1)} s`;
const points = (v: number) => `${Math.round(v)} points`;
const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// The metrics that back each weakness key (api-contract / spec 02).
const ROWS: Record<WeaknessKey, Row[]> = {
  piece_safety: [
    { metric: 'hung_pieces_per_game', label: 'Hung pieces per game', format: perGame },
    { metric: 'early_loss_pct', label: 'Losses by move 20', format: percent },
  ],
  time_use: [
    { metric: 'unused_clock_loss_pct', label: 'Losses with clock left', format: percent },
    { metric: 'avg_seconds_per_move', label: 'Average time per move', format: seconds },
    { metric: 'fast_blunder_share', label: 'Blunders played in under 5 s', format: percent },
  ],
  resigning: [{ metric: 'early_resign_count', label: 'Resignations too early', format: String }],
  conversion: [{ metric: 'conversion_rate', label: 'Winning positions converted', format: percent }],
  opening: [{ metric: 'opening_errors_per_game', label: 'Opening errors per game', format: perGame }],
  tactics_vision: [{ metric: 'blunders_per_game', label: 'Blunders per game', format: perGame }],
  transfer: [{ metric: 'puzzle_gap', label: 'Puzzle rating above game rating', format: points }],
};

export function WeaknessCard({ item, metrics }: { item: Item; metrics: WeaknessMetrics }) {
  const title = WEAKNESS_LABELS[item.key];
  return (
    <article className="card flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h3 className="text-lg font-semibold">{title}</h3>
        <p className="text-subtle">{capitalise(item.evidence)}</p>
      </header>
      <div className="flex flex-col gap-1">
        <p className="text-sm text-subtle">Priority {Math.round(clampPct(item.score, 1))}%</p>
        <ProgressBar percent={clampPct(item.score, 1)} label={`${title} priority`} />
      </div>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        {(ROWS[item.key] ?? []).map((row) => (
          <div key={row.metric} className="flex flex-col">
            <dt className="text-subtle">{row.label}</dt>
            <dd className="font-semibold tabular-nums">{row.format(metrics[row.metric])}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}
