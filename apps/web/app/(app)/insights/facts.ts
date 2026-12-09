import type { NoteFacts } from '@/lib/ai/note';
import type { HabitTag, Goal, InsightsResponse, LadderResponse, Weakness, WeaknessKey } from '@/lib/types';
import type { Progress } from '@/lib/types/progress';
import { HABIT_WEAKNESS } from '@/components/HabitsCard';

// The facts the coach note is written from. Missing data becomes null or an empty list.
export function coachFacts(
  insights: InsightsResponse | null,
  progress: Progress | null,
  ladder: LadderResponse | null,
  goals: Goal[],
): NoteFacts {
  const top = insights?.weakness?.top[0] ?? null;
  return {
    weakness: top ? { key: top.key, evidence: top.evidence } : null,
    trends: progress?.trends?.metrics.slice(0, 2).map(({ key, recent, previous }) => ({ key, recent, previous })) ?? [],
    rating: ladder?.rating ?? null,
    target: ladder?.target ?? null,
    goals: goals.map((g) => ({ title: g.title, progress: g.progress, target: g.target })),
  };
}

// The weakness to show under "Biggest weakness": the biggest one, unless it is the topic of the top habit.
// Returns null when every listed weakness is the top habit's topic.
export function pickWeakness(top: Weakness['top'], topHabit: HabitTag | null): Weakness['top'][number] | null {
  const habitKey: WeaknessKey | null = topHabit ? HABIT_WEAKNESS[topHabit] : null;
  return top.find((w) => w.key !== habitKey) ?? null;
}
