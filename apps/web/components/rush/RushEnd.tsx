'use client';

import Link from 'next/link';
import { RUSH_STRIKE_LIMIT, remainingMs, type RushState } from '@/lib/rush';

function endReason(state: RushState): string {
  if (state.strikes >= RUSH_STRIKE_LIMIT) return 'Three strikes. Run over.';
  if (remainingMs(state.endAt, state.now) === 0) return "Time's up.";
  return 'You ran out of puzzles.';
}

// Score, best, a "New best!" mark, the missed positions, and Play again.
export function RushEnd({ state, busy, onAgain }: { state: RushState; busy: boolean; onAgain: () => void }) {
  const best = Math.max(state.best, state.solved);
  const isNewBest = state.solved > state.best;
  return (
    <section aria-labelledby="rush-end-title" className="flex flex-col gap-6">
      <div className="card-hero flex flex-col gap-3">
        <h2 id="rush-end-title" className="text-h1">
          {endReason(state)}
        </h2>
        <p className="text-xl font-bold tabular-nums">
          Solved {state.solved} {state.solved === 1 ? 'puzzle' : 'puzzles'}
        </p>
        <p className="text-subtle">
          Best for {state.mode} minutes: <span className="font-semibold tabular-nums">{best}</span>
          {isNewBest && (
            <span className="ml-2 rounded-full bg-gold px-2.5 py-0.5 text-sm font-bold text-ink">New best!</span>
          )}
        </p>
        <button type="button" className="btn btn-primary w-full sm:w-fit" disabled={busy} onClick={onAgain}>
          Play again
        </button>
      </div>

      {state.missed.length > 0 && (
        <div className="card flex flex-col gap-3">
          <h3 className="text-h2">Missed puzzles</h3>
          <ol className="flex flex-col gap-2">
            {state.missed.map((m, i) => (
              <li key={m.puzzleId} className="flex flex-wrap items-center justify-between gap-2">
                <span>Puzzle {i + 1}</span>
                <Link className="font-semibold text-accent underline" href={`/analysis?fen=${encodeURIComponent(m.fen)}`}>
                  Open in analysis
                </Link>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
