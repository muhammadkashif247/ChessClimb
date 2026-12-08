// Game review explanation (spec 03 `explain_move`). Facts come from the live review analysis (lib/review/facts.ts).
import type { ExplainFacts, Explanation } from '@/lib/types';
import { allMovesAllowed } from './validate';
import { grounded } from './grounded';
import { explainSystem } from './prompts';
import { explainTemplate } from './templates';
import { explanationSchema } from './schemas';

// Live facts carry no tags: they are not produced in the browser yet.
export type ExplainInput = Omit<ExplainFacts, 'tags'>;

export async function explainMove(
  facts: ExplainInput,
): Promise<{ explanation: Explanation; source: 'ai' | 'template' }> {
  const allowed = [facts.played_san, facts.best_san, ...facts.pv_san];
  const result = await grounded<Explanation>({
    kind: 'explain_move',
    facts,
    system: explainSystem(facts.player_band),
    schemaName: 'move_explanation',
    schema: explanationSchema,
    maxTokens: 350,
    fields: ['summary', 'what_went_wrong', 'better_idea', 'habit_tip'],
    valid: (e) => allMovesAllowed(Object.values(e), allowed),
    template: () => explainTemplate(facts),
  });
  return { explanation: result.value, source: result.source };
}
