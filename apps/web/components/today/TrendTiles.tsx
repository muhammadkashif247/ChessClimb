import { trendState, type Trend } from '@/lib/progress';
import type { Progress, TrendMetric } from '@/lib/types/progress';

type Trends = NonNullable<Progress['trends']>;

const MIN_GAMES = 6;

// Tiles in display order, with a friendly label and value format per metric key.
const TILES: Record<string, { label: string; format: (n: number) => string }> = {
  blunders_per_game: {
    label: 'Blunders per game',
    format: (n) => n.toFixed(1),
  },
  hung_pieces_per_game: {
    label: 'Hung pieces per game',
    format: (n) => n.toFixed(1),
  },
  avg_seconds_per_move: {
    label: 'Seconds per move',
    format: (n) => `${Math.round(n)}s`,
  },
};

const WORD: Record<Trend, string> = {
  better: 'better',
  worse: 'worse',
  same: 'same',
};
const COLOUR: Record<Trend, string> = {
  better: 'text-accent',
  worse: 'text-danger',
  same: 'text-subtle',
};

function Tile({ metric }: { metric: TrendMetric }) {
  const tile = TILES[metric.key];
  const state = metric.previous === null ? null : trendState(metric.recent, metric.previous, metric.better);
  const arrow = state === 'same' || state === null ? '→' : metric.recent > (metric.previous ?? 0) ? '▲' : '▼';
  return (
    <li className="card-raised flex flex-col gap-1 p-4">
      <p className="text-sm font-semibold text-subtle">{tile.label}</p>
      <p className="text-h2 tabular-nums">{tile.format(metric.recent)}</p>
      {state && (
        <p className={`flex items-center gap-1 text-sm font-bold ${COLOUR[state]}`}>
          <span aria-hidden="true">{arrow}</span>
          <span>{WORD[state]}</span>
        </p>
      )}
    </li>
  );
}

// "Am I improving?" tiles, compared with the previous window of the user's own games.
export function TrendTiles({ trends, analysed }: { trends: Progress['trends']; analysed: number }) {
  return (
    <section aria-labelledby="trend-title" className="flex flex-col gap-3">
      <h2 id="trend-title" className="text-h2">
        Am I improving?
      </h2>
      {trends ? (
        <Tiles trends={trends} />
      ) : (
        <p className="text-subtle">Analyse {Math.max(0, MIN_GAMES - analysed)} more games to see your trends</p>
      )}
    </section>
  );
}

function Tiles({ trends }: { trends: Trends }) {
  const metrics = Object.keys(TILES).flatMap((key) => trends.metrics.filter((m) => m.key === key));
  if (metrics.length === 0) return null;
  return (
    <>
      <ul className="grid gap-3 sm:grid-cols-3">
        {metrics.map((metric) => (
          <Tile key={metric.key} metric={metric} />
        ))}
      </ul>
      <p className="text-sm text-faint">vs previous {trends.window} games</p>
    </>
  );
}
