'use client';

import { useEffect, useRef, useState } from 'react';
import { explainMiss, missFacts, type Miss } from '@/lib/ai/puzzle-miss';
import type { Solve } from '@/lib/puzzle-solve';
import type { Puzzle } from '@/lib/types';
import { SourceNote } from './SourceNote';

const TITLE = "Why didn't that work?";

type Props = {
  puzzle: Puzzle;
  // The position before the wrong move, and the wrong move itself (a legal UCI).
  fen: string;
  uci: string;
  solve: Solve;
  band: string;
};

// The engine runs only when the user asks, so a failed puzzle costs nothing until then.
export function PuzzleWhy({ puzzle, fen, uci, solve, band }: Props) {
  const [result, setResult] = useState<{ miss: Miss; source: 'ai' | 'template' } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The Why button is replaced by the explanation, so focus moves to the explanation.
  const explainRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (result) explainRef.current?.focus();
  }, [result]);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const facts = await missFacts(fen, uci, puzzle, solve, band);
      if (!facts) {
        setError('That move could not be checked.');
        return;
      }
      setResult(await explainMiss(facts));
    } catch {
      setError('The explanation could not load. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  }

  if (!result) {
    return (
      <div className="flex flex-col gap-2">
        <button type="button" className="btn w-fit" onClick={() => void run()} disabled={busy} aria-busy={busy}>
          {busy ? 'Checking…' : TITLE}
        </button>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <section ref={explainRef} tabIndex={-1} aria-live="polite" aria-label={TITLE} className="card flex flex-col gap-3 focus:outline-none">
      <h3 className="text-lg font-semibold">{TITLE}</h3>
      <p>{result.miss.what_went_wrong}</p>
      <p>{result.miss.better_idea}</p>
      <SourceNote source={result.source} />
    </section>
  );
}
