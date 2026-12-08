import type { Puzzle } from '@/lib/types';
import type { Solve } from '@/lib/puzzle-solve';
import { isChessComUrl } from '@/lib/chesscom-url';
import { isUserTurn } from '@/lib/puzzle-solve';

export type AttemptView = {
  solved: boolean;
  state: 'saving' | 'saved' | 'queued' | 'failed';
  delta: number | null;
};

type Props = {
  puzzle: Puzzle;
  solve: Solve;
  result: AttemptView | null;
  rating: number | null;
  streak: number;
  solution: string[];
  offline: boolean;
  loading: boolean;
  onNext: () => void;
};

function turnMessage(puzzle: Puzzle, solve: Solve): string {
  if (solve.status === 'solved') return 'Solved!';
  if (solve.status === 'failed') return 'Not this time. The solution is below.';
  return isUserTurn(puzzle, solve) ? 'Your move.' : 'Opponent is moving…';
}

function attemptText(result: AttemptView): string {
  if (result.state === 'saving') return 'Saving your attempt…';
  if (result.state === 'queued') return 'Saved on this device. It will sync when you are back online.';
  if (result.state === 'failed') return 'This attempt could not be saved.';
  if (result.delta === null) return '';
  const delta = Math.round(result.delta);
  const sign = delta >= 0 ? '+' : '';
  return `Puzzle rating change: ${sign}${delta}`;
}

// Everything under the board: whose move it is, the result, rating, streak and Next.
export function PuzzleStatus({ puzzle, solve, result, rating, streak, solution, offline, loading, onNext }: Props) {
  const finished = solve.status !== 'playing';
  return (
    <section aria-labelledby="puzzle-status-title" className="card flex flex-col gap-3">
      <h2 id="puzzle-status-title" className="sr-only">
        Puzzle status
      </h2>
      <p className="text-lg font-semibold" aria-live="polite">
        {turnMessage(puzzle, solve)}
      </p>
      {result && <p className="text-subtle">{attemptText(result)}</p>}
      {solve.status === 'failed' && solution.length > 0 && (
        <p>
          <span className="font-semibold">Solution:</span> {solution.join(' ')}
        </p>
      )}
      {puzzle.source === 'own' && puzzle.game_url && !isChessComUrl(puzzle.game_url) && (
        <p className="text-subtle">From your game</p>
      )}
      {puzzle.source === 'own' && isChessComUrl(puzzle.game_url) && (
        <a
          href={puzzle.game_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center w-fit font-semibold text-accent underline underline-offset-4"
        >
          From your game (opens in a new tab)
        </a>
      )}
      <p className="text-sm text-subtle tabular-nums">
        Puzzle rating: {rating === null ? '—' : Math.round(rating)} · Streak: {streak}
        {offline && ' · Offline: using saved puzzles'}
      </p>
      <button type="button" className="btn btn-primary w-fit" onClick={onNext} disabled={!finished || loading}>
        Next puzzle
      </button>
    </section>
  );
}
