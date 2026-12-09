'use client';

import { useState, type FormEvent } from 'react';
import { Button, Section } from '@/components/ui';
import { loadLine, type MoveLine } from '@/lib/analysis-board';

// Paste a position (FEN) or a game (PGN) to load it as the new line.
export function LoadPosition({ onLoad }: { onLoad: (line: MoveLine) => void }) {
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState(false);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const line = loadLine(text);
    setInvalid(line === null);
    if (line) onLoad(line);
  }

  return (
    <Section>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <label htmlFor="load-position" className="font-semibold">
          Paste a position or game
        </label>
        <textarea
          id="load-position"
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="rounded-md border border-line-strong bg-surface p-2 font-mono text-sm"
        />
        {invalid && (
          <p role="alert" className="text-danger">
            That is not a position or game we can read
          </p>
        )}
        <Button type="submit" className="w-fit">
          Load
        </Button>
      </form>
    </Section>
  );
}
