'use client';

import { useSyncExternalStore } from 'react';
import { browserStore, readBest, RUSH_MODES, type RushMode } from '@/lib/rush';

const subscribeNone = () => () => {};

function useStoredBest(mode: RushMode): number {
  return useSyncExternalStore(
    subscribeNone,
    () => readBest(browserStore(), mode),
    () => 0,
  );
}

function ModeButton({ mode, busy, onStart }: { mode: RushMode; busy: RushMode | null; onStart: (mode: RushMode) => void }) {
  const best = useStoredBest(mode);
  return (
    <li>
      <button
        type="button"
        className="card-raised flex w-full flex-col gap-1 text-left disabled:opacity-60"
        disabled={busy !== null}
        onClick={() => onStart(mode)}
      >
        <span className="text-lg font-semibold">{mode} minutes</span>
        <span className="text-subtle">
          {busy === mode ? 'Loading puzzles…' : `Best: ${best} solved`}
        </span>
      </button>
    </li>
  );
}

// Choose a run length. Three strikes or time up ends the run.
export function ModePicker({ busy, onStart }: { busy: RushMode | null; onStart: (mode: RushMode) => void }) {
  return (
    <section aria-labelledby="rush-pick-title" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="rush-pick-title" className="text-xl font-bold">
          Pick a run
        </h2>
        <p className="text-subtle">Solve as many puzzles as you can. Three wrong moves end the run.</p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2">
        {RUSH_MODES.map((mode) => (
          <ModeButton key={mode} mode={mode} busy={busy} onStart={onStart} />
        ))}
      </ul>
    </section>
  );
}
