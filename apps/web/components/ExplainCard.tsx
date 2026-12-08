'use client';

import Link from 'next/link';
import { useState } from 'react';
import { explainMove, type ExplainInput } from '@/lib/ai/explain';
import { getSettings } from '@/lib/ai/settings';
import type { Explanation } from '@/lib/types';

type Result = { explanation: Explanation; source: 'ai' | 'template'; hasKey: boolean };

// Explanations already made in this session, keyed by game and ply, so revisiting a move is free.
const cache = new Map<string, Result>();

type Props = {
  // `${gameId}:${ply}`: one explanation per move.
  cacheKey: string;
  // Built in the browser from the live analysis (lib/review/facts.ts). Stockfish supplies every fact.
  facts: ExplainInput;
};

// Explains one labelled move. The tag says whether the user's AI model or the basic template wrote it.
export function ExplainCard({ cacheKey, facts }: Props) {
  const [result, setResult] = useState<Result | null>(cache.get(cacheKey) ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const { explanation, source } = await explainMove(facts);
      const res: Result = { explanation, source, hasKey: getSettings() !== null };
      cache.set(cacheKey, res);
      setResult(res);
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
          {busy ? 'Explaining…' : 'Explain this move'}
        </button>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    );
  }

  const { explanation, source, hasKey } = result;
  const id = `explain-${cacheKey}`;
  return (
    <section aria-labelledby={id} className="card flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={id} className="text-lg font-semibold">
          Explanation
        </h3>
        <span className="rounded-full border border-line px-2.5 py-0.5 text-xs font-semibold">
          {source === 'ai' ? 'AI' : 'Template'}
        </span>
      </div>
      {!hasKey && (
        <p className="text-sm text-subtle">
          <Link href="/settings/ai" className="font-semibold text-accent underline underline-offset-4">
            Add your AI key
          </Link>{' '}
          for a fuller explanation.
        </p>
      )}
      <p>{explanation.summary}</p>
      <div>
        <p className="font-semibold">What went wrong</p>
        <p>{explanation.what_went_wrong}</p>
      </div>
      <div>
        <p className="font-semibold">A better idea</p>
        <p>{explanation.better_idea}</p>
      </div>
      <div>
        <p className="font-semibold">Habit tip</p>
        <p>{explanation.habit_tip}</p>
      </div>
    </section>
  );
}
