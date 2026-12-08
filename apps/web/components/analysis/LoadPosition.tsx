'use client';

import { useState, type FormEvent } from 'react';
import { loadLine, type MoveLine } from '@/lib/analysis-board';

// Paste a FEN or PGN to load it as the new line.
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
    <form onSubmit={submit} className="card flex flex-col gap-3">
      <label htmlFor="load-position" className="font-bold">
        Load a FEN or PGN
      </label>
      <textarea
        id="load-position"
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="rounded-md border-2 border-line-strong bg-surface-3 p-2 font-mono text-sm"
      />
      {invalid && (
        <p role="alert" className="text-danger">
          That is not a valid FEN or PGN
        </p>
      )}
      <button type="submit" className="btn w-fit">
        Load
      </button>
    </form>
  );
}
