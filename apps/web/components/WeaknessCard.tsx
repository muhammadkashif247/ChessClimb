import { WEAKNESS_LABELS } from '@/lib/labels';
import type { Weakness, WeaknessKey, WeaknessMetrics } from '@/lib/types';
import type { Progress } from '@/lib/types/progress';
import { TREND_METRIC, trendFor, type Direction, type Trend } from '@/lib/weakness-trend';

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

// Trend metrics that have no row above (early_resign_rate) are rates, so they use percent.
function formatterFor(key: WeaknessKey): (value: number) => string {
  const metric = TREND_METRIC[key];
  const row = ROWS[key].find((r) => r.metric === metric);
  return row ? row.format : percent;
}

const PILL: Record<Direction, { text: string; icon: string; className: string }> = {
  improving: { text: 'Improving', icon: '▲', className: 'bg-accent-soft text-accent' },
  holding: { text: 'Holding', icon: '–', className: 'bg-surface-2 text-subtle' },
  worse: { text: 'Worse', icon: '▼', className: 'bg-danger-soft text-danger-edge' },
};

function TrendLine({ trend, format }: { trend: Trend; format: (v: number) => string }) {
  const pill = PILL[trend.direction];
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold ${pill.className}`}>
        <span aria-hidden="true">{pill.icon}</span>
        {pill.text}
      </span>
      {trend.previous !== null && (
        <span className="text-subtle tabular-nums">
          was {format(trend.previous)} → now {format(trend.recent)}
        </span>
      )}
    </div>
  );
}

type CardProps = { item: Item; metrics: WeaknessMetrics; lead?: boolean; progress?: Progress | null };

export function WeaknessCard({ item, metrics, lead = false, progress = null }: CardProps) {
  const title = WEAKNESS_LABELS[item.key];
  const trend = progress ? trendFor(item.key, progress) : null;
  return (
    <article className="card flex flex-col gap-4 rounded-2xl">
      <header className="flex flex-col gap-1">
        {lead && <p className="text-overline text-gold-ink uppercase">Biggest leak</p>}
        <h3 className="text-lg font-semibold">{title}</h3>
        <p className="text-subtle">{capitalise(item.evidence)}</p>
      </header>
      {trend && <TrendLine trend={trend} format={formatterFor(item.key)} />}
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
