'use client';

import { useMemo, useState } from 'react';
import { PuzzleTrainer, type TrainerSession } from '@/components/PuzzleTrainer';
import { ProgressBar } from '@/components/ProgressBar';
import { HabitCard } from './HabitCard';
import { SessionEnd } from './SessionEnd';

export const MISTAKES_SIZE = 5;

// Runs one fixed set of own puzzles through the trainer, then shows the end screen.
export function MistakesSession() {
  const [solvedFlags, setSolvedFlags] = useState<boolean[]>([]);
  const [finished, setFinished] = useState(false);

  // Stable identity: the trainer's effects depend on it.
  const session = useMemo<TrainerSession>(
    () => ({
      source: 'own',
      size: MISTAKES_SIZE,
      emptyText: 'No mistakes to fix yet — analyse more games.',
      onPuzzleEnd: (_puzzle, solved) => setSolvedFlags((flags) => [...flags, solved]),
      onFinish: () => setFinished(true),
      renderAfter: (puzzle, solved) => <HabitCard puzzle={puzzle} showLine={solved} />,
    }),
    [],
  );

  if (finished) {
    return <SessionEnd solved={solvedFlags.filter(Boolean).length} total={solvedFlags.length} />;
  }

  const done = solvedFlags.length;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p className="text-lg font-semibold tabular-nums" aria-live="polite">
          {done} / {MISTAKES_SIZE}
        </p>
        <ProgressBar percent={(done / MISTAKES_SIZE) * 100} label="Mistakes fixed" />
      </div>
      <PuzzleTrainer session={session} />
    </div>
  );
}
