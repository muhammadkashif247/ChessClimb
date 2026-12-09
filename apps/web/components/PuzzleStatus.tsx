import type { Puzzle } from '@/lib/types';
import type { Solve } from '@/lib/puzzle-solve';
import { isChessComUrl } from '@/lib/chesscom-url';
import { isUserTurn, userColor } from '@/lib/puzzle-solve';
import { Button, Disclosure } from '@/components/ui';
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

// The one status line: whose move it is while open, and the outcome note once missed.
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

const CHECK = 'M5 12.5l4.5 4.5L19 7.5';
const CROSS = 'M6 6l12 12M18 6L6 18';

// A check or cross and one line: the whole celebration or setback.
function Verdict({ ok, text }: { ok: boolean; text: string }) {
  return (
    <p role="status" className={`flex items-center gap-2 text-lg font-semibold ${ok ? 'text-accent' : 'text-danger'}`}>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="size-5 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={ok ? CHECK : CROSS} />
      </svg>
      {text}
    </p>
  );
}

// Under the board: one status line, the result, the best line on a miss, and Next. Details sit at the bottom.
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
  const message = checking ? 'Checking your move…' : turnMessage(puzzle, solve);
  const attempt = result ? attemptText(result) : '';
  const gameUrl = puzzle.game_url;
  return (
    <section aria-labelledby="puzzle-status-title" className="flex flex-col gap-3">
      <h2 id="puzzle-status-title" className="sr-only">
        Puzzle status
      </h2>
      {solve.status === 'solved' && <Verdict ok text={hinted ? 'Solved with a hint' : 'Solved!'} />}
      {solve.status === 'failed' && <Verdict ok={false} text="Missed it" />}
      {message && (
        <p className="font-semibold text-ink" aria-live="polite">
          {message}
        </p>
      )}
      {solve.status === 'solved' && alsoGood && <p className="text-accent">{`Also good — the stored answer was ${alsoGood}.`}</p>}
      {solve.status === 'solved' && hinted && <p className="text-subtle">Counts as a miss for your review schedule.</p>}
      {attempt && <p className="text-subtle">{attempt}</p>}
      {solve.status === 'failed' && solution.length > 0 && <SanChips moves={solution} />}
      {solve.status === 'failed' && afterWrongFen && <EngineShowWhy fen={afterWrongFen} userColor={userColor(puzzle)} />}
      <Button
        variant={finished ? 'primary' : 'secondary'}
        block
        className="sm:w-fit"
        onClick={onNext}
        disabled={!finished || loading}
      >
        {nextLabel ?? 'Next puzzle'}
      </Button>
      <Disclosure summary="Details">
        <p className="text-sm text-subtle tabular-nums">{`Puzzle rating ${puzzle.rating}`}</p>
        {streak > 0 && <p className="text-sm text-subtle">{`${streak} in a row`}</p>}
        {offline && <p className="text-sm text-subtle">Offline: using saved puzzles</p>}
        {puzzle.source === 'own' && gameUrl && isChessComUrl(gameUrl) && (
          <Button variant="ghost" href={gameUrl} external className="w-fit">
            From your game
          </Button>
        )}
        {puzzle.source === 'own' && gameUrl && !isChessComUrl(gameUrl) && <p className="text-sm text-subtle">From your game</p>}
      </Disclosure>
    </section>
  );
}
