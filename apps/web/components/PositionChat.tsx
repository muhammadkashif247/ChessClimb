'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Bubble } from './CoachBubble';
import { askPosition, type HistoryTurn, type PositionAnswer } from '@/lib/ai/position-chat';
import { getSettings } from '@/lib/ai/settings';

const MAX_QUESTION = 500;

type Pair = { question: string; answer: PositionAnswer | null };

const SOURCE_NOTE = {
  ai: 'Written by your AI',
  engine: 'Built from the engine',
} as const;

// Turns the answered pairs into the history the model sees (plain user and assistant turns).
function historyOf(pairs: Pair[]): HistoryTurn[] {
  return pairs.flatMap((p) =>
    p.answer ? [{ role: 'user' as const, content: p.question }, { role: 'assistant' as const, content: p.answer.text }] : [],
  );
}

// A question about the board on screen. The FEN is attached automatically; history lives only in this panel.
export function PositionChat({ fen, band, context = '' }: { fen: string; band: string; context?: string }) {
  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const [pairs, setPairs] = useState<Pair[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Bumped when the position changes, so an answer to the old position is dropped.
  const epoch = useRef(0);

  useEffect(() => {
    setHasKey(getSettings() !== null);
  }, []);

  useEffect(() => {
    epoch.current += 1;
    setPairs([]);
    setDraft('');
    setError(null);
    setBusy(false);
  }, [fen]);

  async function ask(event: FormEvent) {
    event.preventDefault();
    const question = draft.trim();
    if (!question || busy) return;
    const mine = epoch.current;
    setBusy(true);
    setError(null);
    setDraft('');
    try {
      const answer = await askPosition({ fen, band, context, history: historyOf(pairs), question });
      if (mine !== epoch.current) return;
      setPairs((p) => [...p, { question, answer }]);
    } catch {
      if (mine !== epoch.current) return;
      setDraft(question);
      setError('The engine could not analyse this position. Try again.');
    } finally {
      if (mine === epoch.current) setBusy(false);
    }
  }

  const notice = pairs.at(-1)?.answer?.notice ?? null;

  return (
    <details className="card">
      <summary className="cursor-pointer font-semibold">Ask about this position</summary>
      <div className="mt-4 flex flex-col gap-4">
        {hasKey === false && (
          <p className="text-sm text-subtle">
            Answers use the engine alone. <Link href="/settings/ai" className="underline">Add your AI key</Link> for
            written answers.
          </p>
        )}
        <ol aria-label="Position questions" aria-live="polite" aria-busy={busy} className="flex flex-col gap-3">
          {pairs.length === 0 && <li className="text-subtle">Ask a question about this position.</li>}
          {pairs.flatMap((p, i) =>
            p.answer
              ? [
                  <Bubble key={`q${i}`} mine label="You" text={p.question} />,
                  <Bubble
                    key={`a${i}`}
                    mine={false}
                    label="Coach"
                    note={SOURCE_NOTE[p.answer.source]}
                    text={p.answer.text}
                  />,
                ]
              : [],
          )}
        </ol>
        {busy && <p role="status" className="text-subtle">The coach is thinking…</p>}
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        {notice && (
          <p role="alert" className="text-sm text-danger">
            {notice}
          </p>
        )}
        <form className="flex flex-col gap-2" onSubmit={ask} aria-busy={busy}>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Your question
            <input
              type="text"
              className="rounded-xl border border-line bg-surface px-3 py-2.5 font-normal text-ink"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={MAX_QUESTION}
              placeholder="What is the plan here?"
              disabled={busy}
            />
          </label>
          <button type="submit" className="btn btn-primary w-fit" disabled={busy || !draft.trim()}>
            Send
          </button>
        </form>
      </div>
    </details>
  );
}
