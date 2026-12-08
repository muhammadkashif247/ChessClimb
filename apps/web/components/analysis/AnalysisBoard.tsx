'use client';

import { useState } from 'react';
import { Board } from '@/components/Board';
import {
  currentFen,
  lastMove,
  lineSan,
  makeMove,
  newLine,
  START_FEN,
  stepBack,
  stepForward,
  type MoveLine,
} from '@/lib/analysis-board';
import { EnginePanel } from './EnginePanel';
import { LoadPosition } from './LoadPosition';

// The board, its line and the controls. Any legal move extends the line from the position on screen.
export function AnalysisBoard({ initialFen }: { initialFen: string | null }) {
  const [line, setLine] = useState<MoveLine>(() => newLine(initialFen ?? START_FEN));
  const fen = currentFen(line);
  const san = lineSan(line);

  function onMove(uci: string): boolean {
    const next = makeMove(line, uci);
    if (next) setLine(next);
    return next !== null;
  }

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <div className="flex w-full flex-col gap-4 lg:flex-1">
        <Board fen={fen} onMove={onMove} lastMove={lastMove(line)} />
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn" onClick={() => setLine(stepBack(line))} disabled={line.index === 0}>
            Back
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => setLine(stepForward(line))}
            disabled={line.index === line.ucis.length}
          >
            Forward
          </button>
          <button type="button" className="btn" onClick={() => setLine(newLine(START_FEN))}>
            Reset
          </button>
        </div>
        <p className="text-subtle tabular-nums">
          {san.length === 0
            ? 'No moves yet. Drag a piece to start a line.'
            : san.map((m, i) => (i === line.index - 1 ? `[${m}]` : m)).join(' ')}
        </p>
      </div>
      <aside className="flex w-full flex-col gap-4 lg:w-[360px]">
        <LoadPosition onLoad={setLine} />
        <EnginePanel fen={fen} />
      </aside>
    </div>
  );
}
