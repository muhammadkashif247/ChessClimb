import { Section, Stat } from '@/components/ui';
import { trendState, type Trend } from '@/lib/progress';
import type { Progress, TrendMetric } from '@/lib/types/progress';

type Trends = NonNullable<Progress['trends']>;

const MIN_GAMES = 6;

// Tiles in display order, with a friendly label and value format per metric key.
const TILES: Record<string, { label: string; format: (n: number) => string }> = {
  blunders_per_game: {
    label: 'Big mistakes per game',
    format: (n) => n.toFixed(1),
  },
  hung_pieces_per_game: {
    label: 'Pieces left unprotected per game',
    format: (n) => n.toFixed(1),
  },
  avg_seconds_per_move: {
    label: 'Seconds per move',
    format: (n) => `${Math.round(n)}s`,
  },
};

const WORD: Record<Trend, string> = { better: 'better', worse: 'worse', same: 'same' };
const COLOUR: Record<Trend, string> = { better: 'text-accent', worse: 'text-danger', same: 'text-subtle' };

function TrendHint({ metric }: { metric: TrendMetric }) {
  const state = metric.previous === null ? null : trendState(metric.recent, metric.previous, metric.better);
  if (state === null) return null;
  const arrow = state === 'same' ? '→' : metric.recent > (metric.previous ?? 0) ? '▲' : '▼';
  return (
    <span className={`inline-flex items-center gap-1 font-semibold ${COLOUR[state]}`}>
      <span aria-hidden="true">{arrow}</span>
      <span>{WORD[state]}</span>
    </span>
  );
}

// "Am I improving?" tiles, compared with the previous window of the user's own games.
export function TrendTiles({ trends, analysed }: { trends: Progress['trends']; analysed: number }) {
  return (
    <Section title="Am I improving?">
      {trends ? (
        <Tiles trends={trends} />
      ) : (
        <p className="text-subtle">Analyse {Math.max(0, MIN_GAMES - analysed)} more games to see your trends</p>
      )}
    </Section>
  );
}

function Tiles({ trends }: { trends: Trends }) {
  const metrics = Object.keys(TILES).flatMap((key) => trends.metrics.filter((m) => m.key === key));
  if (metrics.length === 0) return null;
  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-3">
        {metrics.map((metric) => (
          <li key={metric.key}>
            <Stat label={TILES[metric.key].label} value={TILES[metric.key].format(metric.recent)} hint={<TrendHint metric={metric} />} />
          </li>
        ))}
      </ul>
      <p className="text-sm text-faint">vs previous {trends.window} games</p>
    </>
  );
}
