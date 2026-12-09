'use client';

import { useRef, useState } from 'react';
import { Board } from '@/components/Board';
import { getEngine } from '@/lib/engine/engine';
import { uciToSan } from '@/lib/chess';
import { gradeRetry, retryTargets } from '@/lib/review/retry';
import { recordRetryMiss } from '@/lib/review/retry-practice';
import type { Analysis } from '@/lib/review/types';

type Status = 'idle' | 'checking' | 'right' | 'wrong' | 'error';

// Retry mode: the user's mistakes in order, each graded against the engine. It replaces the board area while on.
export function RetryMistakes({ analysis, onExit }: { analysis: Analysis; onExit: () => void }) {
  const { game, fens, evals, moves } = analysis;
  const targets = retryTargets(moves, game.color);
  const [index, setIndex] = useState(0);
  const [found, setFound] = useState(0);
  const [status, setStatus] = useState<Status>('idle');
  const [played, setPlayed] = useState<string | null>(null);
  const [showAnswer, setShowAnswer] = useState(false);
  // Bumped on Next, so a grade that arrives late for the previous move is ignored.
  const round = useRef(0);
  // When the current position was shown, for the practice attempt's time.
  const shownAt = useRef(Date.now());

  const move = targets[index];
  if (!move) {
    return (
      <section aria-labelledby="retry-done" className="card flex flex-col gap-4">
        <h2 id="retry-done" className="text-lg font-semibold">
          Retry finished
        </h2>
        <p className="text-lg font-semibold tabular-nums">
          {found} of {targets.length} found
        </p>
        <button type="button" className="btn btn-primary self-start" onClick={onExit}>
          Back to the review
        </button>
      </section>
    );
  }

  const fen = fens[move.ply];
  const bestUci = evals[move.ply]?.best_uci ?? '';
  const busy = status === 'checking' || status === 'right';

  function attempt(uci: string) {
    if (busy) return;
    const current = round.current;
    setStatus('checking');
    setPlayed(uciToSan(fen, uci) ?? uci);
    setShowAnswer(false);
    Promise.resolve()
      .then(() => gradeRetry({ move, fen, bestUci, uci }, getEngine()))
      .then((ok) => {
        if (round.current !== current) return;
        setStatus(ok ? 'right' : 'wrong');
        if (ok) setFound((n) => n + 1);
        else void recordRetryMiss(game.id, move.ply, Date.now() - shownAt.current);
      })
      .catch(() => {
        if (round.current === current) setStatus('error');
      });
  }

  function next() {
    round.current += 1;
    shownAt.current = Date.now();
    setIndex((i) => i + 1);
    setStatus('idle');
    setPlayed(null);
    setShowAnswer(false);
  }

  return (
    <section aria-labelledby="retry-title" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="retry-title" className="text-lg font-semibold">
          Find a better move than {move.played_san}
        </h2>
        <span className="text-sm text-subtle tabular-nums">
          {index + 1} of {targets.length}
        </span>
      </div>
      <Board
        fen={fen}
        orientation={game.color}
        onMove={(uci) => {
          attempt(uci);
          // The piece snaps back; the board only changes when the user moves on.
          return false;
        }}
      />
      <div aria-live="polite" className="card flex flex-col gap-3">
        {status === 'idle' && <p className="text-subtle">Drag a piece, or tap it and then its target square.</p>}
        {status === 'checking' && <p className="font-semibold">Checking…</p>}
        {status === 'right' && <p className="font-semibold text-accent">Correct. You played {played}.</p>}
        {status === 'wrong' && <p className="font-semibold text-danger">Not quite. Try again</p>}
        {status === 'error' && <p className="text-subtle">The engine could not check that move. Try again.</p>}
        {showAnswer && (
          <p>
            Best move: <span className="font-semibold">{move.best_san}</span>
            {move.pv_san.length > 0 && <span className="block text-sm text-subtle">Line: {move.pv_san.slice(0, 4).join(' ')}</span>}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {status === 'wrong' && !showAnswer && (
            <button type="button" className="btn" onClick={() => setShowAnswer(true)}>
              Show the answer
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={next}>
            Next
          </button>
          <button type="button" className="btn btn-ghost" onClick={onExit}>
            Back to the review
          </button>
        </div>
      </div>
    </section>
  );
}
