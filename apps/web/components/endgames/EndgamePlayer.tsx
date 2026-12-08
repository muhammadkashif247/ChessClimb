'use client';

import { useEffect, useState } from 'react';
import { Board } from '@/components/Board';
import { describeOutcome, scoreFor, userMoveCount } from '@/lib/play/game';
import { endgameVerdict } from '@/lib/play/endgame-verdict';
import { useEngineGame } from '@/lib/play/useEngineGame';
import type { Endgame } from '@/lib/types/endgames';
import { markDone } from './doneStore';

const SKILL = 20;
const MOVETIME_MS = 400;
// The user's moves before the game is called a draw: 50 to mate, 30 to hold a draw.
const MOVE_LIMIT = { win: 50, draw: 30 } as const;
const GOAL_TEXT = {
  win: 'Checkmate the computer. You have 50 moves.',
  draw: 'Hold the draw. You have 30 moves, and must not be checkmated.',
} as const;

// Restart remounts the run with a fresh game.
export function EndgamePlayer({ endgame }: { endgame: Endgame }) {
  const [run, setRun] = useState(0);
  return <EndgameRun key={run} endgame={endgame} onRestart={() => setRun((n) => n + 1)} />;
}

function EndgameRun({ endgame, onRestart }: { endgame: Endgame; onRestart: () => void }) {
  // The user is to move from the FEN.
  const userColor = endgame.color;
  const limit = MOVE_LIMIT[endgame.goal];
  const { game, error, makeMove, retry } = useEngineGame({
    startFen: endgame.fen,
    userColor,
    skill: SKILL,
    movetime: MOVETIME_MS,
    moveLimit: limit,
  });
  const [revealed, setRevealed] = useState(false);
  const { moves_uci: moves, status, outcome } = game;
  const score = outcome ? scoreFor(outcome, userColor) : null;
  const verdict = endgameVerdict(endgame.goal, score);
  const userMoves = userMoveCount(endgame.fen, moves, userColor);

  useEffect(() => {
    if (verdict === 'pass') markDone(endgame.id);
  }, [verdict, endgame.id]);

  const statusText =
    verdict === 'pass'
      ? 'Passed. Well played.'
      : verdict === 'fail'
        ? `Not passed. ${describeOutcome(outcome!, userColor)}.`
        : status === 'engine'
          ? 'Computer is thinking…'
          : 'Your move.';

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <Board
        fen={game.fen}
        orientation={userColor}
        onMove={makeMove}
        lastMove={moves.length > 0 ? moves[moves.length - 1] : null}
      />
      <section className="card flex flex-col gap-3" aria-label="Endgame">
        <p className="text-lg font-bold" aria-live="polite">
          {statusText}
        </p>
        <p className="text-subtle">Goal: {GOAL_TEXT[endgame.goal]}</p>
        <p className="text-sm text-subtle">
          Your moves: {userMoves} of {limit}
        </p>
        {error && (
          <p role="alert" className="flex flex-wrap items-center gap-2">
            {error}
            <button type="button" className="btn" onClick={retry}>
              Try again
            </button>
          </p>
        )}
        {revealed && (
          <p className="rounded-md bg-surface-2 p-3">
            The engine&apos;s move: <strong>{endgame.best_san}</strong>
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={onRestart}>
            Restart
          </button>
          {!revealed && (
            <button type="button" className="btn" onClick={() => setRevealed(true)}>
              Show the engine&apos;s move
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
