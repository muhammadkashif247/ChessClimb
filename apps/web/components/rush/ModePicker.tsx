'use client';

import { useSyncExternalStore } from 'react';
import { browserStore, readBest, RUSH_MODES, type RushMode } from '@/lib/rush';
import { Button, Section } from '@/components/ui';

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
      <Button block disabled={busy !== null} onClick={() => onStart(mode)} className="justify-between">
        <span>{`${mode} minutes`}</span>
        <span className="font-normal text-subtle">{busy === mode ? 'Loading puzzles…' : `Best: ${best} solved`}</span>
      </Button>
    </li>
  );
}

// Choose a run length. Three strikes or time up ends the run.
export function ModePicker({ busy, onStart }: { busy: RushMode | null; onStart: (mode: RushMode) => void }) {
  return (
    <Section title="Pick a run">
      <p className="text-subtle">Solve as many puzzles as you can. Three wrong moves end the run.</p>
      <ul className="flex flex-col gap-2">
        {RUSH_MODES.map((mode) => (
          <ModeButton key={mode} mode={mode} busy={busy} onStart={onStart} />
        ))}
      </ul>
    </Section>
  );
}
