'use client';

import { useState, type FormEvent } from 'react';

// A labelled box for typing a square name such as "e4". Enter submits, then the box clears.
export function NameSquareForm({ onGuess }: { onGuess: (input: string) => void }) {
  const [text, setText] = useState('');

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!text.trim()) return;
    onGuess(text);
    setText('');
  }

  return (
    <form onSubmit={submit} className="flex flex-col items-center gap-2">
      <label htmlFor="vision-square-name" className="font-semibold">
        Square name
      </label>
      <input
        id="vision-square-name"
        name="square"
        type="text"
        autoFocus
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="min-h-12 w-32 rounded-md border border-line-strong bg-surface px-3 text-center text-xl font-semibold text-ink"
      />
    </form>
  );
}
