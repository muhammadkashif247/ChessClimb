import { habitQuestion } from '@/lib/ai/habits';
import { solutionSan } from '@/lib/puzzle-solve';
import type { Puzzle } from '@/lib/types';
import { Section } from '@/components/ui';
import { SanChips } from './SanChips';

// After a mistakes puzzle: the habit to build for its theme. A missed puzzle already shows the line in PuzzleStatus.
export function HabitCard({ puzzle, showLine }: { puzzle: Puzzle; showLine: boolean }) {
  const line = showLine ? solutionSan(puzzle) : [];
  return (
    <Section title="Habit check">
      {line.length > 0 && <SanChips moves={line} />}
      <p className="text-ink">{habitQuestion(puzzle.themes[0] ?? '')}</p>
    </Section>
  );
}
