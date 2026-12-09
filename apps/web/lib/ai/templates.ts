// Template texts used when no valid AI answer exists (spec 03). Port of explain.rs and debrief.rs.
import { evalText } from './format';
import type { DebriefFacts, ExplainFacts, Explanation } from '@/lib/types';
import type { Debrief } from './debrief';

export function explainTemplate(f: Omit<ExplainFacts, 'tags'>): Explanation {
  return {
    summary: `You played ${f.played_san}. For the side that moved, the evaluation went from ${f.eval_before} to ${f.eval_after}.`,
    what_went_wrong: `The move ${f.played_san} was a ${f.label}.`,
    better_idea: `Better was ${f.best_san} (line: ${f.pv_san.join(' ')}).`,
    habit_tip: "Habit: before moving, ask what your opponent's last move attacks.",
  };
}

export function debriefTemplate(f: DebriefFacts): Debrief {
  const finalEval = evalText(f.final_cp, f.final_mate);
  return {
    verdict: `The run ended ${f.result}. At the end the evaluation was ${finalEval} for you.`,
    key_moment: `It started at ${evalText(f.start_cp, null)} and finished at ${finalEval}.`,
    tip: 'Before each move, check which of your pieces the last move attacks.',
  };
}
