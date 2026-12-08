import { GameStoryCard } from '@/components/GameStoryCard';
import { MOVE_DOT, MOVE_LABELS } from '@/lib/labels';
import { keyMoments, sideSummary, type Side } from '@/lib/review/score';
import type { LiveGame, LiveMove } from '@/lib/review/types';
import type { Label } from '@/lib/engine/win';

const ORDER: Label[] = ['best', 'good', 'inaccuracy', 'mistake', 'blunder'];

type Props = {
  game: LiveGame;
  moves: LiveMove[];
  series: number[];
  sans: string[];
  complete: boolean;
  // Jumps to a ply (the position after a move).
  onJump: (ply: number) => void;
};

// "12. Nf3" for the move that led to ply `ply`; black's moves use "12... e5".
function moveName(ply: number, sans: string[]): string {
  const index = ply - 1;
  const number = Math.floor(index / 2) + 1;
  return `${number}${index % 2 === 0 ? '.' : '...'} ${sans[index] ?? ''}`;
}

// Accuracy and label counts for both players, plus the three biggest swings in the game.
export function ReviewSummary({ game, moves, series, sans, complete, onJump }: Props) {
  const scored = moves.map((m) => ({ side: m.side, label: m.label, accuracy: m.accuracy }));
  const players: { side: Side; name: string; rating: number | null }[] = [
    { side: 'white', name: game.white.username, rating: game.white.rating },
    { side: 'black', name: game.black.username, rating: game.black.rating },
  ];
  const moments = complete ? keyMoments(series) : [];

  return (
    <section aria-labelledby="summary-title" className="card flex flex-col gap-4">
      <h2 id="summary-title" className="text-lg font-semibold">
        Summary
      </h2>
      <div className="grid grid-cols-2 gap-4">
        {players.map(({ side, name, rating }) => {
          const summary = sideSummary(scored, side);
          return (
            <div key={side} className="flex min-w-0 flex-col gap-2">
              <p className="truncate font-semibold">
                {name} {game.color === side && <span className="text-sm text-subtle">(you)</span>}
              </p>
              <p className="text-sm text-subtle">Rating {rating ?? '—'}</p>
              <p className="font-display text-3xl font-black tabular-nums">
                {summary.accuracy === null ? '—' : `${Math.round(summary.accuracy)}%`}
              </p>
              <p className="text-xs text-subtle">Accuracy{complete ? '' : ' so far'}</p>
              <ul aria-label={`${name} move labels`} className="flex flex-col gap-1 text-sm">
                {ORDER.map((label) => (
                  <li key={label} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5">
                      <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${MOVE_DOT[label]}`} />
                      {MOVE_LABELS[label]}
                    </span>
                    <span className="font-semibold tabular-nums">{summary.counts[label]}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      {moments.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="font-semibold">Key moments</p>
          <div className="flex flex-wrap gap-2">
            {moments.map((m) => (
              <button
                key={m.ply}
                type="button"
                onClick={() => onJump(m.ply)}
                aria-label={`Jump to ${moveName(m.ply, sans)}, a swing of ${Math.round(m.swing)} points`}
                className="min-h-11 rounded-full bg-surface-3 px-3 font-semibold hover:bg-line"
              >
                {moveName(m.ply, sans)}
              </button>
            ))}
          </div>
        </div>
      )}
      {complete && <GameStoryCard game={game} moves={moves} series={series} sans={sans} />}
    </section>
  );
}
