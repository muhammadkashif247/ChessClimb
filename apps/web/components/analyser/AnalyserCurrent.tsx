import type { AnalysisProgress } from '@/lib/runner/analysis';
import { ProgressBar } from '@/components/ProgressBar';

type Current = AnalysisProgress['current'];

// One row per game being analysed right now, each with its own position bar.
export function AnalyserCurrent({ current }: { current: Current | undefined }) {
  if (!current || current.length === 0) return null;
  return (
    <ul className="flex flex-col gap-3" aria-label="Games in progress">
      {current.map((game) => {
        const percent = game.total > 0 ? (game.done / game.total) * 100 : 0;
        return (
          <li key={game.gameId} className="flex flex-col gap-1">
            <p className="flex justify-between gap-2 text-sm">
              <span className="min-w-0 truncate font-semibold">{game.label}</span>
              <span className="shrink-0 tabular-nums text-subtle">
                {game.done}/{game.total}
              </span>
            </p>
            <ProgressBar percent={percent} label={`Positions analysed in ${game.label}`} />
          </li>
        );
      })}
    </ul>
  );
}
