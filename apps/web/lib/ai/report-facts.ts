// Facts and text shapes for the weekly report (spec 12, section 4). Built only from data Today already loads.
import type { Goal, Progress } from '@/lib/types';
import type { ActionId } from './actions';
import { weekStart } from './note';

export type ReportFacts = {
  week_start: string;
  streak: { days_this_week: number; target_days: number; weeks: number };
  xp: { level: number; total: number };
  since_start: { puzzles_solved: number; lessons_done: number; scenarios_passed: number; games_analysed: number };
  trends: { key: string; recent: number; previous: number | null; better: 'lower' | 'higher' }[];
  weaknesses: { key: string; evidence: string }[];
  goals: { title: string; progress: number; target: number; status: string }[];
  mistakes_due: number;
  rating: number | null;
  target: number | null;
};

/** What the model returns and what the cache stores. */
export type ReportText = {
  went_well: string;
  work_on: string;
  plan: string;
  action_id: ActionId;
};

export type ReportInput = {
  progress: Progress;
  ladder: { rating: number | null; target: number } | null;
  weaknesses: { key: string; evidence: string }[];
  goals: Goal[];
  now?: Date;
};

export const TOP_WEAKNESSES = 3;

export function reportFacts(input: ReportInput): ReportFacts {
  const { progress: p, ladder } = input;
  return {
    week_start: weekStart(input.now),
    streak: { days_this_week: p.streak.days_this_week, target_days: p.streak.target_days, weeks: p.streak.weeks },
    xp: { level: p.xp.level, total: p.xp.total },
    since_start: { ...p.since_start },
    trends: (p.trends?.metrics ?? []).map(({ key, recent, previous, better }) => ({ key, recent, previous, better })),
    weaknesses: input.weaknesses.slice(0, TOP_WEAKNESSES).map(({ key, evidence }) => ({ key, evidence })),
    goals: input.goals.map(({ title, progress, target, status }) => ({ title, progress, target, status })),
    mistakes_due: p.mistakes_due,
    rating: ladder?.rating ?? null,
    target: ladder?.target ?? null,
  };
}
