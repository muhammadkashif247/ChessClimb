'use client';

import type { FormEvent, RefObject } from 'react';
import { Button } from '@/components/ui';

export const CHIPS = [
  'Where did I go wrong?',
  'What was my best moment?',
  'Explain the board on screen',
  'What should I practice from this game?',
];
const MAX_QUESTION = 500;

// The empty-state suggestions, one list item.
export function Chips({ busy, onPick }: { busy: boolean; onPick: (chip: string) => void }) {
  return (
    <li className="flex flex-col gap-2">
      {CHIPS.map((chip) => (
        <Button key={chip} block className="justify-start text-left" disabled={busy} onClick={() => onPick(chip)}>
          {chip}
        </Button>
      ))}
    </li>
  );
}

// The question field and Send.
export function QuestionForm({
  busy,
  draft,
  inputRef,
  onDraft,
  onSubmit,
}: {
  busy: boolean;
  draft: string;
  inputRef: RefObject<HTMLInputElement | null>;
  onDraft: (text: string) => void;
  onSubmit: () => void;
}) {
  return (
    <form
      className="flex flex-col gap-2"
      aria-busy={busy}
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Your question
        <input
          ref={inputRef}
          type="text"
          className="rounded-xl border border-line bg-surface px-3 py-2.5 font-normal text-ink"
          value={draft}
          onChange={(e) => onDraft(e.target.value)}
          maxLength={MAX_QUESTION}
          placeholder="Where did I go wrong?"
          disabled={busy}
        />
      </label>
      <Button type="submit" variant="primary" className="self-start" disabled={busy || !draft.trim()}>
        Send
      </Button>
    </form>
  );
}
