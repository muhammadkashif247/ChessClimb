'use client';

import { RUSH_STRIKE_LIMIT, remainingMs, type RushState } from '@/lib/rush';
import { Badge, Button, ListRow, Section } from '@/components/ui';

function endReason(state: RushState): string {
  if (state.strikes >= RUSH_STRIKE_LIMIT) return 'Three strikes. Run over.';
  if (remainingMs(state.endAt, state.now) === 0) return "Time's up.";
  return 'You ran out of puzzles.';
}

// Score, best, a "New best" badge, the missed positions, and Play again.
export function RushEnd({ state, busy, onAgain }: { state: RushState; busy: boolean; onAgain: () => void }) {
  const best = Math.max(state.best, state.solved);
  const isNewBest = state.solved > state.best;
  const solvedText = `Solved ${state.solved} ${state.solved === 1 ? 'puzzle' : 'puzzles'}`;
  return (
    <div className="flex flex-col gap-6">
      <Section title={endReason(state)}>
        <p className="flex items-center gap-2 text-lg text-accent">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
          {solvedText}
        </p>
        <p className="flex flex-wrap items-center gap-2 text-subtle">
          {`Best for ${state.mode} minutes: ${best}`}
          {isNewBest && <Badge tone="accent">New best</Badge>}
        </p>
        <Button variant="primary" className="w-fit" disabled={busy} onClick={onAgain}>
          Play again
        </Button>
      </Section>

      {state.missed.length > 0 && (
        <Section title="Missed puzzles">
          <ul className="flex flex-col divide-y divide-line">
            {state.missed.map((m, i) => (
              <li key={m.puzzleId}>
                <ListRow href={`/analysis?fen=${encodeURIComponent(m.fen)}`} title={`Puzzle ${i + 1}`} meta="Open in analysis" />
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
