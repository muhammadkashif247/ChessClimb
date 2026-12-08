// Game review explanation (spec 03 `explain_move`). Facts come from GET /games/{id}/facts/{ply}.
import type { ExplainFacts, Explanation } from '@/lib/types';
import { allMovesAllowed } from './validate';
import { grounded } from './grounded';
import { explainSystem } from './prompts';
import { explainTemplate } from './templates';
import { explanationSchema } from './schemas';

export async function explainMove(
  facts: ExplainFacts,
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
