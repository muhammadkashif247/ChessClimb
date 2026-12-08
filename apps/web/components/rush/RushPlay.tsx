'use client';

import { Board } from '@/components/Board';
import { formatMmSs } from '@/lib/format';
import { isUserTurn, userColor } from '@/lib/puzzle-solve';
import { RUSH_STRIKE_LIMIT, remainingMs, type RushState } from '@/lib/rush';

// The board, the countdown, the strikes and the solved count. Wrong moves are judged by the reducer.
export function RushPlay({ state, onMove }: { state: RushState; onMove: (uci: string) => boolean }) {
  const current = state.queue[0];
  if (!current) return null;
  const seconds = Math.ceil(remainingMs(state.endAt, state.now) / 1000);
  const lastMove = state.solve.next > 0 ? current.moves[state.solve.next - 1] : null;
  const yourTurn = isUserTurn(current, state.solve);

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <Board fen={state.solve.fen} orientation={userColor(current)} onMove={onMove} lastMove={lastMove} />
      <div className="card flex flex-col gap-4">
        <p className="text-sm font-semibold text-subtle">Time left</p>
        <p role="timer" className="text-display tabular-nums">
          {formatMmSs(seconds)}
        </p>
        <dl className="grid grid-cols-2 gap-4">
          <div>
            <dt className="text-sm text-subtle">Solved</dt>
            <dd className="text-h2 tabular-nums">{state.solved}</dd>
          </div>
          <div>
            <dt className="text-sm text-subtle">Strikes</dt>
            <dd className="text-h2 tabular-nums">
              {state.strikes} of {RUSH_STRIKE_LIMIT}
            </dd>
          </div>
        </dl>
        <p className="text-subtle" role="status">
          {yourTurn ? 'Your move.' : 'The opponent is replying…'}
        </p>
      </div>
    </div>
  );
}
