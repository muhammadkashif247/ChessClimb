'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { askGame, type GameAnswer } from '@/lib/ai/game-chat';
import { getSettings } from '@/lib/ai/settings';
import type { Analysis } from '@/lib/review/types';
import { Chips, QuestionForm } from './AssistantPanel';
import { historyOf, PairView, type Jump, type Pair } from './AssistantReply';

type Props = {
  analysis: Analysis;
  // The ply on the board (0 on the summary).
  current: number;
  band: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // Jumps the review to a ply (the position after a move).
  onJump: (ply: number) => void;
};

// The "Assistant" button and its non-modal panel (spec 18): a 24rem column on lg+, a full-screen sheet below.
// The panel is portalled to body so it sits above the review and the bottom nav.
export function GameAssistant({ analysis, current, band, open, onOpenChange, onJump }: Props) {
  const { game, complete, fens } = analysis;
  const opponent = game.color === 'white' ? game.black.username : game.white.username;
  const [mounted, setMounted] = useState(false);
  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const [pairs, setPairs] = useState<Pair[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [announce, setAnnounce] = useState('');
  const [error, setError] = useState<string | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setHasKey(getSettings() !== null);
    setMounted(true);
  }, []);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const close = useCallback(() => {
    onOpenChange(false);
    buttonRef.current?.focus();
  }, [onOpenChange]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') close();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    setBusy(true);
    setError(null);
    setAnnounce('');
    setDraft('');
    try {
      const answer: GameAnswer = await askGame({
        analysis,
        current,
        band,
        history: historyOf(pairs),
        question,
      });
      setPairs((p) => [...p, { question, answer, ply: current }]);
      setAnnounce('New answer');
    } catch {
      setDraft(question);
      setError('The engine could not analyse this position. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const notice = pairs.at(-1)?.answer.notice ?? null;
  const jump: Jump = {
    color: game.color,
    lastPly: fens.length - 1,
    onJump: (ply) => {
      close();
      onJump(ply);
    },
  };

  const panel = (
    <section
      role="dialog"
      aria-labelledby="assistant-title"
      className="fixed inset-0 z-50 flex flex-col bg-surface pb-[env(safe-area-inset-bottom)] lg:inset-y-0 lg:left-auto lg:right-0 lg:w-[24rem] lg:border-l lg:border-line"
    >
      <header className="flex items-center justify-between gap-3 border-b border-line p-4">
        <h2 id="assistant-title" className="font-semibold">
          Assistant · your game vs {opponent}
        </h2>
        <button type="button" className="btn" onClick={close}>
          Close
        </button>
      </header>
      <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
        {hasKey === false && (
          <p className="text-sm text-subtle">
            Answers use the engine alone.{' '}
            <Link href="/settings/ai" className="underline">
              Add your AI key
            </Link>{' '}
            for written answers.
          </p>
        )}
        <ol aria-label="Assistant messages" className="flex flex-col gap-3">
          {pairs.length === 0 && <Chips busy={busy} onPick={(chip) => void send(chip)} />}
          {pairs.map((p, i) => (
            <PairView key={i} pair={p} jump={jump} />
          ))}
        </ol>
        <p role="status" className="sr-only">
          {announce}
        </p>
        {busy && (
          <p role="status" className="text-subtle">
            The coach is thinking…
          </p>
        )}
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="text-sm text-danger">
            {notice}
          </p>
        )}
        <QuestionForm
          busy={busy}
          draft={draft}
          inputRef={inputRef}
          onDraft={setDraft}
          onSubmit={() => void send(draft)}
        />
      </div>
    </section>
  );

  return (
    <>
      <div className="flex items-center gap-3">
        {!complete && <p className="text-sm text-subtle">Ready when the analysis finishes</p>}
        <button
          ref={buttonRef}
          type="button"
          className="btn"
          aria-expanded={open}
          disabled={!complete}
          onClick={() => onOpenChange(!open)}
        >
          Assistant
        </button>
      </div>
      {open && mounted && createPortal(panel, document.body)}
    </>
  );
}
