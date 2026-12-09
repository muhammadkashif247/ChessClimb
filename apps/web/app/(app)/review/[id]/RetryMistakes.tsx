'use client';

import { useRef, useState } from 'react';
import { Board } from '@/components/Board';
import { Button, Section } from '@/components/ui';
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
      <Section title="Retry finished">
        <p className="text-lg font-semibold tabular-nums">
          {found} of {targets.length} found
        </p>
        <Button variant="primary" className="self-start" onClick={onExit}>
          Back to the review
        </Button>
      </Section>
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
    <Section
      title={`Find a better move than ${move.played_san}`}
      action={<span className="text-sm text-subtle tabular-nums">{index + 1} of {targets.length}</span>}
    >
      <Board
        fen={fen}
        orientation={game.color}
        onMove={(uci) => {
          attempt(uci);
          // The piece snaps back; the board only changes when the user moves on.
          return false;
        }}
      />
      <div aria-live="polite" className="flex flex-col gap-3">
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
      </div>
      <div className="flex flex-wrap gap-2">
        {status === 'wrong' && !showAnswer && <Button onClick={() => setShowAnswer(true)}>Show the answer</Button>}
        <Button variant="primary" onClick={next}>
          Next
        </Button>
        <Button variant="ghost" onClick={onExit}>
          Back to the review
        </Button>
      </div>
    </Section>
  );
}
