import { habitQuestion } from '@/lib/ai/habits';
import { solutionSan } from '@/lib/puzzle-solve';
import type { Puzzle } from '@/lib/types';
import { SanChips } from './SanChips';

// After a mistakes puzzle: the habit to build for its theme. A missed puzzle already shows the line in PuzzleStatus.
export function HabitCard({ puzzle, showLine }: { puzzle: Puzzle; showLine: boolean }) {
  const line = showLine ? solutionSan(puzzle) : [];
  return (
    <section aria-labelledby="habit-title" className="card flex flex-col gap-3 animate-rise">
      {line.length > 0 && <SanChips moves={line} />}
      <h3 id="habit-title" className="text-sm font-semibold uppercase tracking-wide text-accent">
        Habit check
      </h3>
      <p className="text-lg">{habitQuestion(puzzle.themes[0] ?? '')}</p>
    </section>
  );
}
