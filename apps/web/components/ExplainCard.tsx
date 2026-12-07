'use client';

import { useState } from 'react';
import { clientApi, ClientApiError } from '@/lib/client-api';
import type { ExplainResponse } from '@/lib/types';

// Explanations already fetched in this session, keyed by game and ply, so revisiting a move is free.
const cache = new Map<string, ExplainResponse>();

function errorText(err: unknown): string {
  if (err instanceof ClientApiError && err.status === 429) return 'The coach is busy today. Try again tomorrow.';
  return 'The explanation could not load. Try again in a moment.';
}

type Props = { gameId: string; ply: number };

// Asks the API to explain one labelled move. The badge says whether an AI model or the basic template wrote it.
export function ExplainCard({ gameId, ply }: Props) {
  const key = `${gameId}:${ply}`;
  const [result, setResult] = useState<ExplainResponse | null>(cache.get(key) ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function explain() {
    setBusy(true);
    setError(null);
    try {
      const res = await clientApi<ExplainResponse>(`/games/${encodeURIComponent(gameId)}/explain/${ply}`, {
        method: 'POST',
      });
      cache.set(key, res);
      setResult(res);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  if (!result) {
    return (
      <div className="flex flex-col gap-2">
        <button type="button" className="btn w-fit" onClick={() => void explain()} disabled={busy} aria-busy={busy}>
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

  const { explanation, source } = result;
  return (
    <section aria-labelledby={`explain-${key}`} className="card flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 id={`explain-${key}`} className="text-lg font-semibold">
          Explanation
        </h3>
        <span className="rounded-full border border-line px-2.5 py-0.5 text-xs font-semibold">
          {source === 'ai' ? 'AI' : 'Basic'}
        </span>
      </div>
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
