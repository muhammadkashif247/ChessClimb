import { Badge } from '@/components/ui';
import type { BadgeTone } from '@/components/ui/Badge';
import { WEAKNESS_LABELS } from '@/lib/labels';
import type { Weakness } from '@/lib/types';
import type { Progress } from '@/lib/types/progress';
import { TREND_METRIC, trendFor, type Direction, type Trend } from '@/lib/weakness-trend';

type Item = Weakness['top'][number];

const perGame = (v: number) => v.toFixed(1);
const percent = (v: number) => `${Math.round(v * 100)}%`;
const seconds = (v: number) => `${v.toFixed(1)} s`;
const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// How each trend metric is shown in the "was → now" line.
const FORMAT_BY_METRIC: Record<string, (value: number) => string> = {
  hung_pieces_per_game: perGame,
  opening_errors_per_game: perGame,
  blunders_per_game: perGame,
  avg_seconds_per_move: seconds,
  conversion_rate: percent,
  early_resign_rate: percent,
};

function formatterFor(item: Item): (value: number) => string {
  const metric = TREND_METRIC[item.key];
  return (metric && FORMAT_BY_METRIC[metric]) || percent;
}

const PILL: Record<Direction, { text: string; tone: BadgeTone }> = {
  improving: { text: 'Improving', tone: 'accent' },
  holding: { text: 'Holding', tone: 'neutral' },
  worse: { text: 'Worse', tone: 'danger' },
};

function TrendLine({ trend, format }: { trend: Trend; format: (v: number) => string }) {
  const pill = PILL[trend.direction];
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <Badge tone={pill.tone}>{pill.text}</Badge>
      {trend.previous !== null && (
        <span className="text-subtle tabular-nums">
          was {format(trend.previous)} → now {format(trend.recent)}
        </span>
      )}
    </div>
  );
}

type CardProps = { item: Item; progress?: Progress | null };

// The biggest weakness: what it is, the evidence and the trend. The caller wraps it in a section.
export function WeaknessCard({ item, progress = null }: CardProps) {
  const title = WEAKNESS_LABELS[item.key];
  const trend = progress ? trendFor(item.key, progress) : null;
  return (
    <article className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h3 className="font-semibold text-ink">{title}</h3>
        <p className="text-subtle">{capitalise(item.evidence)}</p>
      </header>
      {trend && <TrendLine trend={trend} format={formatterFor(item)} />}
    </article>
  );
}
