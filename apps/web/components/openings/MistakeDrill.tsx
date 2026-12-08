'use client';

import { useRef, useState } from 'react';
import { Board } from '@/components/Board';
import { getEngine } from '@/lib/engine/engine';
import { userView } from '@/lib/engine/user-view';
import { winPercent } from '@/lib/engine/win';
import { gradeRetry } from '@/lib/review/retry';
import type { LiveMove } from '@/lib/review/types';
import type { OpeningMistake } from '@/lib/types/openings-mine';

const WIN_NODES = 80_000;

type Phase = 'guess' | 'checking' | 'wrong' | 'error' | 'found' | 'shown' | 'done';

// The user may guess, retry or ask for the answer; a grade is pending only in 'checking'.
const canGuess = (phase: Phase) => phase === 'guess' || phase === 'wrong' || phase === 'error';

// The user is to move in `fen`, so the engine's score is already theirs; userView keeps it correct either way.
async function evalWinBefore(fen: string, color: 'white' | 'black'): Promise<number> {
  const ev = await getEngine().evaluate(fen, { nodes: WIN_NODES });
  const side = fen.split(' ')[1] === 'b' ? 'b' : 'w';
  return winPercent(userView(ev, side, color));
}

// gradeRetry reads only win_before from the move; the other fields come from the mistake row.
function toLiveMove(m: OpeningMistake, winBefore: number): LiveMove {
  return {
    ply: m.ply,
    side: m.color,
    played_san: m.played_san,
    best_san: m.best_san,
    pv_san: [m.best_san],
    cp_before: null,
    mate_before: null,
    cp_after: null,
    mate_after: null,
    win_before: winBefore,
    win_after: 0,
    label: m.label,
    accuracy: 0,
  };
}

// Steps through the user's repeated opening mistakes. Each position is graded once the user moves; nothing is saved.
export function MistakeDrill({ mistakes }: { mistakes: OpeningMistake[] }) {
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('guess');
  const [found, setFound] = useState(0);
  // Bumped whenever the user moves on, so a grade that arrives late is ignored.
  const seq = useRef(0);
  // win_before per fen, so each position is evaluated once.
  const winCache = useRef(new Map<string, Promise<number>>());

  const current = mistakes[index] as OpeningMistake | undefined;

  function winFor(fen: string, color: 'white' | 'black'): Promise<number> {
    let pending = winCache.current.get(fen);
    if (!pending) {
      pending = evalWinBefore(fen, color);
      winCache.current.set(fen, pending);
      pending.catch(() => winCache.current.delete(fen));
    }
    return pending;
  }

  function onMove(uci: string): boolean {
    if (!current || !canGuess(phase)) return false;
    const id = ++seq.current;
    const m = current;
    setPhase('checking');
    winFor(m.fen, m.color)
      .then((winBefore) => gradeRetry({ move: toLiveMove(m, winBefore), fen: m.fen, bestUci: m.best_uci, uci }, getEngine()))
      .then((ok) => {
        if (id !== seq.current) return;
        if (ok) {
          setFound((n) => n + 1);
          setPhase('found');
        } else {
          setPhase('wrong');
        }
      })
      .catch(() => {
        if (id === seq.current) setPhase('error');
      });
    // The piece snaps back: the answer is graded, not played on the board.
    return false;
  }

  function showAnswer() {
    seq.current++;
    setPhase('shown');
  }

  function next() {
    seq.current++;
    if (index + 1 < mistakes.length) {
      setIndex(index + 1);
      setPhase('guess');
    } else {
      setPhase('done');
    }
  }

  function restart() {
    seq.current++;
    setIndex(0);
    setFound(0);
    setPhase('guess');
  }

  if (!current || phase === 'done') {
    return (
      <div className="card flex flex-col gap-3" aria-live="polite">
        <p className="text-lg font-semibold tabular-nums">
          {found} of {mistakes.length} found
        </p>
        <button type="button" className="btn w-fit" onClick={restart}>
          Drill again
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <Board fen={current.fen} orientation={current.color} onMove={canGuess(phase) ? onMove : () => false} />
      <div className="card flex flex-col gap-3" aria-live="polite">
        <p className="font-semibold">Find a better move than {current.played_san}</p>
        <p className="text-sm text-faint tabular-nums">
          Position {index + 1} of {mistakes.length}
        </p>
        {phase === 'guess' && <p>Play your move on the board.</p>}
        {phase === 'checking' && <p role="status">Checking…</p>}
        {phase === 'wrong' && <p className="font-semibold text-danger">Not quite. Try again</p>}
        {phase === 'error' && <p role="alert">The engine could not check that move. Try again.</p>}
        {phase === 'found' && <p className="font-semibold text-accent">Found it</p>}
        {phase === 'shown' && (
          <p>
            The best move was <span className="font-semibold">{current.best_san}</span>.
          </p>
        )}
        {canGuess(phase) && (
          <button type="button" className="btn w-fit" onClick={showAnswer}>
            Show the answer
          </button>
        )}
        {(phase === 'found' || phase === 'shown') && (
          <button type="button" className="btn btn-primary w-fit" onClick={next}>
            Next
          </button>
        )}
      </div>
    </div>
  );
}
