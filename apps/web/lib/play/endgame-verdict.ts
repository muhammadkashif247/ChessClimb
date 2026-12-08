// Pass or fail for an endgame (spec 13 section 2), once the game has a result. Null while it goes on.
// Win: only a win passes. Draw: a draw passes, and so does a win; only a loss fails.
import type { EndgameGoal } from '@/lib/types/endgames';
import type { Score } from './game';

export function endgameVerdict(goal: EndgameGoal, score: Score | null): 'pass' | 'fail' | null {
  if (score === null) return null;
  if (goal === 'win') return score === 'win' ? 'pass' : 'fail';
  return score === 'loss' ? 'fail' : 'pass';
}
