'use client';

import { useCallback, useEffect, useState } from 'react';
import { Board } from './Board';
import { clientApi } from '@/lib/client-api';
import { applySan, applyUci, uciToSan } from '@/lib/chess';
import { reviewText } from '@/lib/drill-review';
import type { OpeningDrillResponse, OpeningDrillResultResponse } from '@/lib/types';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const OPPONENT_DELAY_MS = 500;

type Phase = 'idle' | 'loading' | 'playing' | 'saving' | 'passed' | 'wrong' | 'error';

// SAN without check or mate marks, so "Nf3+" and "Nf3" compare equal.
const bare = (san: string) => san.replace(/[+#]/g, '');

// Even indexes are White's moves, odd are Black's.
const userPlays = (side: 'white' | 'black', i: number) => (i % 2 === 0) === (side === 'white');

// Plays the opponent's moves from the line; the user must play their own. A wrong move ends the line.
export function OpeningDrill() {
  const [line, setLine] = useState<OpeningDrillResponse | null>(null);
  const [fen, setFen] = useState(START);
  const [index, setIndex] = useState(0);
  const [lastMove, setLastMove] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [expected, setExpected] = useState<string | null>(null);
  // Null until the result is saved; the server then says when the line is due again (null = learned).
  const [review, setReview] = useState<OpeningDrillResultResponse | null>(null);

  async function start() {
    setPhase('loading');
    setExpected(null);
    setReview(null);
    try {
      const res = await clientApi<OpeningDrillResponse>('/openings/drill');
      setLine(res);
      setFen(START);
      setIndex(0);
      setLastMove(null);
      setPhase('playing');
    } catch {
      setPhase('error');
    }
  }

  // Records the result. The line id has colons, so it goes into the path as-is (allowed by the BFF).
  const finish = useCallback(async (current: OpeningDrillResponse, passed: boolean) => {
    setPhase('saving');
    try {
      const res = await clientApi<OpeningDrillResultResponse>(`/openings/drill/${current.line_id}`, {
        method: 'POST',
        body: { passed },
      });
      setReview(res);
    } catch {
      setReview(null);
    }
    setPhase(passed ? 'passed' : 'wrong');
  }, []);

  // The opponent's move plays itself after a short pause.
  useEffect(() => {
    if (!line || phase !== 'playing' || index >= line.moves_san.length || userPlays(line.side, index)) return;
    const timer = window.setTimeout(() => {
      const step = applySan(fen, line.moves_san[index]);
      if (step === null) {
        setPhase('error');
        return;
      }
      setFen(step.fen);
      setLastMove(step.uci);
      setIndex(index + 1);
    }, OPPONENT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [line, phase, index, fen]);

  // Line complete after the opponent's last move (the line ends on theirs).
  useEffect(() => {
    if (line && phase === 'playing' && index >= line.moves_san.length) void finish(line, true);
  }, [line, phase, index, finish]);

  function onMove(uci: string): boolean {
    if (!line || phase !== 'playing' || !userPlays(line.side, index)) return false;
    const played = uciToSan(fen, uci);
    const want = line.moves_san[index];
    if (played === null) return false;
    if (bare(played) !== bare(want)) {
      setExpected(want);
      void finish(line, false);
      return false;
    }
    const after = applyUci(fen, uci);
    if (after === null) return false;
    setFen(after);
    setLastMove(uci);
    setIndex(index + 1);
    return true;
  }

  const side = line?.side ?? 'white';
  return (
    <section aria-labelledby="drill-title" className="flex flex-col gap-4">
      <h2 id="drill-title" className="text-lg font-semibold">
        Opening drill
      </h2>
      {phase === 'idle' && (
        <button type="button" className="btn btn-primary w-fit" onClick={() => void start()}>
          Start a line
        </button>
      )}
      {phase === 'loading' && <p role="status">Loading a line…</p>}
      {phase === 'error' && (
        <div role="alert" className="card flex flex-col gap-3">
          <p>The drill could not load. Try again.</p>
          <button type="button" className="btn w-fit" onClick={() => void start()}>
            Try again
          </button>
        </div>
      )}
      {line && phase !== 'idle' && phase !== 'loading' && phase !== 'error' && (
        <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:items-start lg:gap-8">
          <Board
            fen={fen}
            orientation={side}
            lastMove={lastMove}
            onMove={phase === 'playing' ? onMove : () => false}
          />
          <div className="card flex flex-col gap-3" aria-live="polite">
            <p className="font-semibold">You play {side}.</p>
            {phase === 'playing' && <p>Play your move. Your opponent moves on their own.</p>}
            {phase === 'saving' && <p role="status">Saving…</p>}
            {phase === 'passed' && <p>Line passed. {review && reviewText(review.next_due_at)}</p>}
            {phase === 'wrong' && (
              <p>
                Not this time. The move was <span className="font-semibold">{expected}</span>.
                {review && ` ${reviewText(review.next_due_at)}`}
              </p>
            )}
            {(phase === 'passed' || phase === 'wrong') && (
              <button type="button" className="btn btn-primary w-fit" onClick={() => void start()}>
                Next line
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
