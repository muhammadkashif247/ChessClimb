'use client';

import { useCallback, useEffect, useState } from 'react';
import { validateFen } from 'chess.js';
import { Bubble } from './CoachBubble';
import { NoKeyNotice } from './NoKeyNotice';
import { coachFacts } from './train-engine';
import { clientApi } from '@/lib/client-api';
import { AiError } from '@/lib/ai/client';
import { parseActions } from '@/lib/ai/actions';
import { sendCoachMessage, type EngineFacts } from '@/lib/ai/coach';
import { suggestChips, templateAnswer, type Chip, type ChipAnswer } from '@/lib/ai/chips';
import { loadChat, type ChatTurn } from '@/lib/ai/chat-history';
import { getSettings } from '@/lib/ai/settings';
import type { CoachContext } from '@/lib/types';

type Built = { question: string; answer: ChipAnswer };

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

// Chat with the coach using the user's own key. Facts come from the server-loaded context (or /coach/context)
// and, optionally, the engine. Without a key the chips answer from templates only.
export function ChatBox({ context = null }: { context?: CoachContext | null }) {
  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const [ctx, setCtx] = useState<CoachContext | null>(context);
  const [ctxFailed, setCtxFailed] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [built, setBuilt] = useState<Built[]>([]);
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
    if (keyed && !context) loadContext();
  }, [context, loadContext]);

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

  function tapChip(chip: Chip) {
    if (!ctx) return;
    if (hasKey) void send(chip.question);
    else setBuilt((b) => [...b, { question: chip.question, answer: templateAnswer(chip.id, ctx) }]);
  }

  const chipRow = ctx && (
    <div role="group" aria-label="Suggested questions" className="flex flex-wrap gap-2">
      {suggestChips(ctx).map((c) => (
        <button key={c.id} type="button" className="btn text-sm" onClick={() => tapChip(c)} disabled={sending}>
          {c.question}
        </button>
      ))}
    </div>
  );
  const builtBubbles = built.flatMap((b, i) => [
    <Bubble key={`q${i}`} mine label="You" text={b.question} />,
    <Bubble
      key={`a${i}`}
      mine={false}
      label="Coach"
      note="Built from your stats"
      text={b.answer.text}
      actions={b.answer.actions}
    />,
  ]);

  if (hasKey === null) return <p role="status" className="text-subtle">Loading the coach…</p>;
  if (!hasKey) {
    return (
      <div className="flex flex-col gap-4">
        <NoKeyNotice reason="The coach needs your AI key." />
        {ctx && (
          <>
            <ol aria-label="Conversation" className="flex flex-col gap-3">
              {builtBubbles}
            </ol>
            {chipRow}
          </>
        )}
      </div>
    );
  }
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
        {turns.length === 0 && built.length === 0 && <li className="text-subtle">Ask a question to start.</li>}
        {turns.map((m, i) => {
          const parsed = m.role === 'user' ? { text: m.content, actions: [] } : parseActions(m.content, ctx.worst_moves.map((w) => w.game_id));
          return (
            <Bubble
              key={i}
              mine={m.role === 'user'}
              label={m.role === 'user' ? 'You' : 'Coach'}
              text={parsed.text}
              actions={parsed.actions}
            />
          );
        })}
        {builtBubbles}
      </ol>

      {sending && <p role="status" className="text-subtle">The coach is thinking…</p>}
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}

      {chipRow}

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
