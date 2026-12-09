'use client';

import { useMemo, useState } from 'react';
import { Board } from './Board';
import { getEngine } from '@/lib/engine/engine';
import { explainLine } from '@/lib/explain-line';
import type { Side } from '@/lib/review/score';
import { Button, Section } from '@/components/ui';

// Nodes for the line after a failed puzzle move: the same budget as the puzzle engine check (spec 16 §1.3).
export const WHY_NODES = 200_000;

const rejectMove = () => false;

type Props = {
  // The position the line starts from, and the line in UCI (at most four moves are shown).
  fen: string;
  moves: string[];
  userColor: Side;
  onClose: () => void;
};

// Steps through a short line: an arrow on the board and one generated sentence per move.
export function ShowWhy({ fen, moves, userColor, onClose }: Props) {
  const steps = useMemo(() => explainLine(fen, moves, userColor), [fen, moves, userColor]);
  const [index, setIndex] = useState(0);

  if (steps.length === 0) {
    return (
      <Section title="Show why">
        <p>There is no line to show here.</p>
        <Button variant="primary" className="self-start" onClick={onClose}>
          Got it
        </Button>
      </Section>
    );
  }

  const last = steps.length - 1;
  const step = steps[Math.min(index, last)];
  return (
    <Section title="Show why">
      <Board
        fen={step.fen}
        orientation={userColor}
        onMove={rejectMove}
        arrows={[{ from: step.from, to: step.to }]}
      />
      <div aria-live="polite" className="flex flex-col gap-1">
        <p className="font-semibold">{step.sentence}</p>
        <p className="text-sm text-subtle tabular-nums">
          Move {Math.min(index, last) + 1} of {steps.length}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0}>
          Back
        </Button>
        <Button onClick={() => setIndex((i) => Math.min(last, i + 1))} disabled={index >= last}>
          Forward
        </Button>
        <Button variant="primary" onClick={onClose}>
          Got it
        </Button>
      </div>
    </Section>
  );
}

type EngineProps = { fen: string; userColor: Side };

// The "Show why" button for a failed puzzle: the browser engine's line after the wrong move, played with ShowWhy.
export function EngineShowWhy({ fen, userColor }: EngineProps) {
  const [moves, setMoves] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function run() {
    setBusy(true);
    setError(false);
    try {
      const ev = await getEngine().evaluate(fen, { nodes: WHY_NODES });
      setMoves(ev.pv_uci);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  if (moves !== null) {
    return <ShowWhy fen={fen} moves={moves} userColor={userColor} onClose={() => setMoves(null)} />;
  }
  return (
    <div className="flex flex-col gap-2">
      <Button className="self-start" onClick={() => void run()} disabled={busy} aria-busy={busy}>
        {busy ? 'Checking…' : 'Show why'}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-danger">
          The line could not load. Try again in a moment.
        </p>
      )}
    </div>
  );
}
