'use client';

import { useState } from 'react';
import { clientApi, ClientApiError } from '@/lib/client-api';
import type { CoachMessagesResponse, CoachPostResponse } from '@/lib/types';

type Message = CoachMessagesResponse['items'][number];

const SUGGESTIONS = [
  'Why do I keep losing pieces?',
  'What should I work on this week?',
  'How can I stop resigning too early?',
];

function errorText(err: unknown): string {
  if (err instanceof ClientApiError && err.status === 429) {
    return "You've used today's coach messages. Come back tomorrow.";
  }
  if (err instanceof ClientApiError && err.status === 503) {
    return 'The coach is unavailable right now. Try again later.';
  }
  return 'Your message could not be sent. Try again.';
}

type Props = { initial: CoachMessagesResponse };

export function ChatBox({ initial }: Props) {
  const [items, setItems] = useState<Message[]>(initial.items);
  const [remaining, setRemaining] = useState(initial.remaining_today);
  const [draft, setDraft] = useState('');
  const [fen, setFen] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(text: string) {
    const content = text.trim();
    if (!content || sending) return;
    setSending(true);
    setError(null);
    setDraft('');
    const sent: Message = { role: 'user', content, created_at: new Date().toISOString() };
    setItems((prev) => [...prev, sent]);
    try {
      const body = { content, ...(fen.trim() ? { fen: fen.trim() } : {}) };
      const res = await clientApi<CoachPostResponse>('/coach/messages', { method: 'POST', body });
      const reply: Message = { role: 'assistant', content: res.reply, created_at: new Date().toISOString() };
      setItems((prev) => [...prev, reply]);
      setRemaining(res.remaining_today);
    } catch (err) {
      setItems((prev) => prev.filter((m) => m !== sent));
      setDraft(content);
      setError(errorText(err));
    } finally {
      setSending(false);
    }
  }

  const limitReached = remaining <= 0;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-subtle" aria-live="polite">
        {remaining} {remaining === 1 ? 'message' : 'messages'} left today
      </p>

      <ol aria-label="Conversation" aria-live="polite" className="flex flex-col gap-3">
        {items.length === 0 && <li className="text-subtle">Ask a question to start.</li>}
        {items.map((m, i) => (
          <li
            key={i}
            className={`card max-w-[90%] whitespace-pre-wrap ${m.role === 'user' ? 'self-end' : 'self-start'}`}
          >
            <span className="mb-1 block text-xs font-semibold text-subtle">{m.role === 'user' ? 'You' : 'Coach'}</span>
            {m.content}
          </li>
        ))}
      </ol>

      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {SUGGESTIONS.map((s) => (
          <button key={s} type="button" className="btn text-sm" onClick={() => void send(s)} disabled={sending || limitReached}>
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
            maxLength={1000}
            disabled={sending || limitReached}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Attach a position (FEN, optional)
          <input
            className="rounded-xl border border-line bg-surface px-3 py-2.5 font-mono text-sm text-ink"
            value={fen}
            onChange={(e) => setFen(e.target.value)}
            placeholder="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
            disabled={sending || limitReached}
          />
        </label>
        <button type="submit" className="btn btn-primary w-fit" disabled={sending || limitReached || !draft.trim()}>
          {sending ? 'Sending…' : 'Send'}
        </button>
        {limitReached && <p className="text-subtle">You have used today&apos;s messages. Come back tomorrow.</p>}
      </form>
    </div>
  );
}
