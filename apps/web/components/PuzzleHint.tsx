'use client';

import { useEffect, useRef, useState } from 'react';
import { hintSteps } from '@/lib/puzzle-hints';
import type { Solve } from '@/lib/puzzle-solve';
import type { Puzzle } from '@/lib/types';
import { Button } from '@/components/ui';

type Props = {
  puzzle: Puzzle;
  solve: Solve;
  onHinted: () => void;
  // Marks the square of the piece to move on the board (null clears it).
  onSquare: (square: string | null) => void;
  // True while the engine judges a move: a hint pressed then would not be seen by the verdict.
  disabled?: boolean;
};

// Three reveals (spec 16 §1.4): the idea from the solution, the square to look at, then the move.
// Mounted with a key per user move, so each move starts with no hint shown.
export function PuzzleHint({ puzzle, solve, onHinted, onSquare, disabled = false }: Props) {
  const steps = hintSteps(puzzle, solve);
  const [level, setLevel] = useState(0);
  // Each reveal removes the button that was clicked, so focus moves to the revealed text.
  const revealRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (level > 0) revealRef.current?.focus();
  }, [level]);
  const square = steps?.square ?? null;
  useEffect(() => {
    if (level >= 2) onSquare(square);
  }, [level, square, onSquare]);
  // Leaving this move (unmount) clears the square.
  useEffect(() => () => onSquare(null), [onSquare]);

  if (!steps) return null;

  function reveal(next: number) {
    if (next === 1) onHinted();
    setLevel(next);
  }

  return (
    <section aria-label="Hint" className="flex flex-col gap-3">
      {level === 0 && (
        <Button variant="secondary" className="w-fit" disabled={disabled} onClick={() => reveal(1)}>
          Hint
        </Button>
      )}
      {level >= 1 && (
        <div ref={revealRef} tabIndex={-1} aria-live="polite" className="flex flex-col gap-1 text-ink focus:outline-none">
          <p>{steps.idea}</p>
          {level >= 2 && <p>The highlighted square holds the piece to move.</p>}
          {level === 3 && <p className="font-semibold">{`The move is ${steps.san}.`}</p>}
        </div>
      )}
      {level === 1 && (
        <Button variant="secondary" className="w-fit" disabled={disabled} onClick={() => reveal(2)}>
          Show me where
        </Button>
      )}
      {level === 2 && (
        <Button variant="secondary" className="w-fit" disabled={disabled} onClick={() => reveal(3)}>
          Show the move
        </Button>
      )}
    </section>
  );
}
