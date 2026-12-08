'use client';

import { useCallback, useEffect, useState } from 'react';
import { validateFen } from 'chess.js';
import { NoKeyNotice } from './NoKeyNotice';
import { coachFacts } from './train-engine';
import { clientApi } from '@/lib/client-api';
import { AiError } from '@/lib/ai/client';
import { sendCoachMessage, type EngineFacts } from '@/lib/ai/coach';
import { loadChat, type ChatTurn } from '@/lib/ai/chat-history';
import { getSettings } from '@/lib/ai/settings';
import type { CoachContext } from '@/lib/types';

const SUGGESTIONS = [
  'Why do I keep losing pieces?',
  'What should I work on this week?',
  'How can I stop resigning too early?',
];

function errorText(err: unknown): string {
  if (err instanceof RangeError) return 'Your message must be 1 to 2000 characters.';
  if (err instanceof AiError) {
    if (err.code === 'http' && (err.status === 401 || err.status === 403)) {
      return 'Your AI key was rejected. Check it in AI settings.';
    }
    if (err.code === 'http' && err.status === 429) return 'Your AI provider is busy or out of quota. Try again later.';
    if (err.code === 'timeout') return 'The coach took too long to answer. Try again.';
    if (err.code === 'network') return 'Could not reach your AI provider. Check your connection.';
  }
  return 'The coach could not answer right now. Try again.';
}

// Chat with the coach using the user's own key. Facts come from /coach/context and, optionally, the engine.
export function ChatBox() {
  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const [ctx, setCtx] = useState<CoachContext | null>(null);
  const [ctxFailed, setCtxFailed] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [draft, setDraft] = useState('');
  const [fen, setFen] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadContext = useCallback(() => {
    setCtxFailed(false);
    clientApi<CoachContext>('/coach/context')
      .then(setCtx)
      .catch(() => setCtxFailed(true));
  }, []);

  // Storage and the key are browser-only, so they are read after mount.
  useEffect(() => {
    const keyed = getSettings() !== null;
    setHasKey(keyed);
    setTurns(loadChat());
    if (keyed) loadContext();
  }, [loadContext]);

  async function send(text: string) {
    const content = text.trim();
    const position = fen.trim();
    if (!content || sending || !ctx) return;
    if (position && !validateFen(position).ok) {
      setError('That position is not a valid FEN.');
      return;
    }
    setSending(true);
    setError(null);
    setDraft('');
    try {
      const engine: EngineFacts | undefined = position ? await coachFacts(position) : undefined;
      await sendCoachMessage(ctx, content, engine);
      setTurns(loadChat());
    } catch (err) {
      setDraft(content);
      setError(errorText(err));
    } finally {
      setSending(false);
    }
  }

  if (hasKey === null) return <p role="status" className="text-subtle">Loading the coach…</p>;
  if (!hasKey) return <NoKeyNotice reason="The coach needs your AI key." />;
  if (ctxFailed) {
    return (
      <section role="alert" className="card flex flex-col gap-3">
        <p>The coach could not load your data. Check your connection.</p>
        <button type="button" className="btn w-fit" onClick={loadContext}>
          Try again
        </button>
      </section>
    );
  }
  if (!ctx) return <p role="status" className="text-subtle">Loading the coach…</p>;

  return (
    <div className="flex flex-col gap-4">
      <ol aria-label="Conversation" aria-live="polite" className="flex flex-col gap-3">
        {turns.length === 0 && <li className="text-subtle">Ask a question to start.</li>}
        {turns.map((m, i) => (
          <li
            key={i}
            className={`card max-w-[90%] whitespace-pre-wrap ${m.role === 'user' ? 'self-end' : 'self-start'}`}
          >
            <span className="mb-1 block text-xs font-semibold text-subtle">{m.role === 'user' ? 'You' : 'Coach'}</span>
            {m.content}
          </li>
        ))}
      </ol>

      {sending && <p role="status" className="text-subtle">The coach is thinking…</p>}
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {SUGGESTIONS.map((s) => (
          <button key={s} type="button" className="btn text-sm" onClick={() => void send(s)} disabled={sending}>
            {s}
          </button>
        ))}
      </div>

      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send(draft);
        }}
      >
        <label className="flex flex-col gap-1 font-semibold">
          Message
          <textarea
            className="min-h-24 rounded-xl border border-line bg-surface p-3 font-normal text-ink"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={2000}
            disabled={sending}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Attach a position (FEN, optional)
          <input
            className="rounded-xl border border-line bg-surface px-3 py-2.5 font-mono text-sm text-ink"
            value={fen}
            onChange={(e) => setFen(e.target.value)}
            placeholder="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
            disabled={sending}
          />
        </label>
        <button type="submit" className="btn btn-primary w-fit" disabled={sending || !draft.trim()}>
          {sending ? 'Sending…' : 'Send'}
        </button>
      </form>
    </div>
  );
}
