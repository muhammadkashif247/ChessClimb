'use client';

import Link from 'next/link';
import { useState } from 'react';
import { explainMove } from '@/lib/ai/explain';
import { getSettings } from '@/lib/ai/settings';
import { clientApi } from '@/lib/client-api';
import type { ExplainFacts, Explanation } from '@/lib/types';

type Result = { explanation: Explanation; source: 'ai' | 'template'; hasKey: boolean };

// Explanations already made in this session, keyed by game and ply, so revisiting a move is free.
const cache = new Map<string, Result>();

async function explain(gameId: string, ply: number): Promise<Result> {
  // Facts come from the server (Stockfish only); the explanation is written in the browser (spec 09).
  const facts = await clientApi<ExplainFacts>(`/games/${encodeURIComponent(gameId)}/facts/${ply}`);
  const { explanation, source } = await explainMove(facts);
  return { explanation, source, hasKey: getSettings() !== null };
}

type Props = { gameId: string; ply: number };

// Explains one labelled move. The tag says whether the user's AI model or the basic template wrote it.
export function ExplainCard({ gameId, ply }: Props) {
  const key = `${gameId}:${ply}`;
  const [result, setResult] = useState<Result | null>(cache.get(key) ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const res = await explain(gameId, ply);
      cache.set(key, res);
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
  return (
    <section aria-labelledby={`explain-${key}`} className="card flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`explain-${key}`} className="text-lg font-semibold">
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
