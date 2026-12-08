'use client';

import { useEffect, useRef, useState } from 'react';
import { hintSentence } from '@/lib/ai/hint';
import { hintSteps, type HintSteps } from '@/lib/puzzle-hints';
import type { Solve } from '@/lib/puzzle-solve';
import type { Puzzle } from '@/lib/types';
import { SourceNote } from './SourceNote';

type Props = {
  puzzle: Puzzle;
  solve: Solve;
  band: string;
  onHinted: () => void;
};

// Two reveals: the idea and the piece to move (one sentence, AI or template), then the move in SAN.
// Mounted with a key per user move, so each move starts with no hint shown.
export function PuzzleHint({ puzzle, solve, band, onHinted }: Props) {
  const steps = hintSteps(puzzle, solve);
  const [level, setLevel] = useState(0);
  const [sentence, setSentence] = useState<{ text: string; source: 'ai' | 'template' } | null>(null);
  const [busy, setBusy] = useState(false);
  // Each reveal removes the button that was clicked, so focus moves to the revealed text.
  const revealRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (level > 0) revealRef.current?.focus();
  }, [level]);

  if (!steps) return null;

  async function reveal(h: HintSteps) {
    setBusy(true);
    onHinted();
    try {
      setSentence(await hintSentence(h, band));
      setLevel(1);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Hint" className="card flex flex-col gap-3">
      {level === 0 && (
        <button type="button" className="btn w-fit" onClick={() => void reveal(steps)} disabled={busy} aria-busy={busy}>
          {busy ? 'Thinking…' : 'Hint'}
        </button>
      )}
      {level >= 1 && (
        <div ref={revealRef} tabIndex={-1} aria-live="polite" className="flex flex-col gap-1 focus:outline-none">
          {sentence && (
            <>
              <p>{sentence.text}</p>
              <SourceNote source={sentence.source} />
            </>
          )}
          {level === 2 && <p className="font-semibold">The move is {steps.san}.</p>}
        </div>
      )}
      {level === 1 && (
        <button type="button" className="btn w-fit" onClick={() => setLevel(2)}>
          Show the move
        </button>
      )}
    </section>
  );
}
