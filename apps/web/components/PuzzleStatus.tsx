import type { Puzzle } from '@/lib/types';
import type { Solve } from '@/lib/puzzle-solve';
import { isChessComUrl } from '@/lib/chesscom-url';
import { isUserTurn, userColor } from '@/lib/puzzle-solve';
import { CountUp } from './CountUp';
import { EngineShowWhy } from './ShowWhy';
import { SanChips } from './mistakes/SanChips';

export type AttemptView = {
  solved: boolean;
  state: 'saving' | 'saved' | 'queued' | 'failed';
  delta: number | null;
};

type Props = {
  puzzle: Puzzle;
  solve: Solve;
  result: AttemptView | null;
  streak: number;
  solution: string[];
  offline: boolean;
  loading: boolean;
  nextLabel?: string;
  // A hint was used: a solve still shows, but it is recorded as a miss.
  hinted?: boolean;
  // The user's move is being judged by the engine (spec 16 §1.3).
  checking?: boolean;
  // Set when the user's move was judged also good: the stored answer, in SAN.
  alsoGood?: string | null;
  // The position after the user's wrong move (spec 16 §2.1). Enables "Show why" on a failed puzzle.
  afterWrongFen?: string | null;
  onNext: () => void;
};

// Only the wrong-move sentence lives here; "Solved!" is the banner, so the text is never duplicated.
function turnMessage(puzzle: Puzzle, solve: Solve): string {
  if (solve.status === 'solved') return '';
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
  return `Your puzzle score changed by ${sign}${delta}`;
}

function Icon({ d }: { d: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6 shrink-0" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

const CHECK = 'M5 12.5l4.5 4.5L19 7.5';
const CROSS = 'M6 6l12 12M18 6L6 18';

// Everything under the board: whose move it is, the result, rating, streak and Next.
export function PuzzleStatus({
  puzzle,
  solve,
  result,
  streak,
  solution,
  offline,
  loading,
  nextLabel,
  hinted = false,
  checking = false,
  alsoGood = null,
  afterWrongFen = null,
  onNext,
}: Props) {
  const finished = solve.status !== 'playing';
  const delta = result?.state === 'saved' ? result.delta : null;
  const message = checking ? 'Checking your move…' : turnMessage(puzzle, solve);
  return (
    <section aria-labelledby="puzzle-status-title" className="card flex flex-col gap-3">
      <h2 id="puzzle-status-title" className="sr-only">
        Puzzle status
      </h2>
      {solve.status === 'solved' && (
        <div
          role="status"
          className={`animate-rise flex flex-wrap items-center gap-3 rounded-xl px-4 py-3 ${hinted ? 'bg-surface-3 text-ink' : 'bg-accent-soft text-accent'}`}
        >
          <Icon d={CHECK} />
          <span className="text-lg font-bold">{hinted ? 'Solved with a hint' : 'Solved!'}</span>
          {delta !== null && delta > 0 && (
            <span className="animate-pop inline-flex items-center rounded-full bg-accent px-2.5 py-0.5 text-sm font-semibold tabular-nums text-accent-ink">
              ▲ +<CountUp to={Math.round(delta)} />
            </span>
          )}
        </div>
      )}
      {solve.status === 'solved' && alsoGood && (
        <p className="font-semibold text-accent">Also good — the stored answer was {alsoGood}.</p>
      )}
      {solve.status === 'solved' && hinted && <p className="text-subtle">Counts as a miss for your review schedule.</p>}
      {solve.status === 'failed' && (
        <div role="status" className="animate-rise flex items-center gap-3 rounded-xl bg-danger-soft px-4 py-3 text-danger-edge">
          <Icon d={CROSS} />
          <span className="text-lg font-bold">Missed it</span>
        </div>
      )}
      {message && (
        <p className="text-lg font-semibold" aria-live="polite">
          {message}
        </p>
      )}
      {result && <p className="text-subtle">{attemptText(result)}</p>}
      {solve.status === 'failed' && solution.length > 0 && <SanChips moves={solution} />}
      {solve.status === 'failed' && afterWrongFen && <EngineShowWhy fen={afterWrongFen} userColor={userColor(puzzle)} />}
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
        This puzzle: {puzzle.rating}
        {streak > 0 && (
          <span className="ml-2 inline-flex rounded-full bg-surface-3 px-2 py-0.5 font-semibold text-ink">
            {streak} in a row
          </span>
        )}
        {offline && ' · Offline: using saved puzzles'}
      </p>
      <button type="button" className="btn btn-primary w-full sm:w-fit" onClick={onNext} disabled={!finished || loading}>
        {nextLabel ?? 'Next puzzle'}
      </button>
    </section>
  );
}
