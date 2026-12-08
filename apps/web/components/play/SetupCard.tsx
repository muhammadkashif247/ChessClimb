'use client';

import { useState } from 'react';
import { nearestStrength, STRENGTHS } from '@/lib/play/strength';
import type { Color } from '@/lib/play/game';
import type { SavedGame } from '@/lib/play/storage';

type Choice = Color | 'random';

type Props = { defaultRating: number | null; onStart: (game: SavedGame) => void };

// aria-pressed carries the state, so the selection is not shown by colour alone.
function Toggle({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className="btn min-h-11 aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent"
    >
      {children}
    </button>
  );
}

const COLOURS: { value: Choice; label: string }[] = [
  { value: 'white', label: 'White' },
  { value: 'black', label: 'Black' },
  { value: 'random', label: 'Random' },
];

// The setup for a new game against the computer. The default strength is nearest to the user's rating.
export function SetupCard({ defaultRating, onStart }: Props) {
  const [rating, setRating] = useState(() => nearestStrength(defaultRating).rating);
  const [choice, setChoice] = useState<Choice>('white');
  const [takebacks, setTakebacks] = useState(true);

  function start() {
    const color = choice === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : choice;
    onStart({ strength: rating, color, takebacks, moves_uci: [], hints: 0, started_at: new Date().toISOString() });
  }

  return (
    <section className="card flex flex-col gap-6" aria-labelledby="setup-title">
      <h2 id="setup-title" className="text-xl font-bold">
        New game
      </h2>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-semibold">Strength</legend>
        <div className="flex flex-wrap gap-2">
          {STRENGTHS.map((s) => (
            <Toggle key={s.rating} pressed={rating === s.rating} onClick={() => setRating(s.rating)}>
              {`About ${s.rating}`}
            </Toggle>
          ))}
        </div>
        <p className="text-sm text-subtle">This is a rough guide to the level, not a rating.</p>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-semibold">Your colour</legend>
        <div className="flex flex-wrap gap-2">
          {COLOURS.map((c) => (
            <Toggle key={c.value} pressed={choice === c.value} onClick={() => setChoice(c.value)}>
              {c.label}
            </Toggle>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-semibold">Takebacks</legend>
        <div className="flex flex-wrap gap-2">
          <Toggle pressed={takebacks} onClick={() => setTakebacks(true)}>
            On
          </Toggle>
          <Toggle pressed={!takebacks} onClick={() => setTakebacks(false)}>
            Off
          </Toggle>
        </div>
      </fieldset>

      <button type="button" className="btn btn-primary w-fit" onClick={start}>
        Start game
      </button>
    </section>
  );
}
