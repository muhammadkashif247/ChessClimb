// Scenario debrief (spec 03 `scenario_debrief`). Facts come from the finish response's debrief_facts.
import type { DebriefFacts } from '@/lib/types';
import { grounded } from './grounded';
import { debriefSystem } from './prompts';
import { debriefSchema } from './schemas';
import { debriefTemplate } from './templates';
import { evalText } from './format';
import { allMovesAllowed } from './validate';

export type Debrief = { verdict: string; key_moment: string; tip: string };

/** The debrief for a finished scenario run. `band` is the player's band (from the coach context). */
export async function scenarioDebrief(
  facts: DebriefFacts,
  band: string,
): Promise<{ debrief: Debrief; source: 'ai' | 'template' }> {
  const modelFacts = {
    theme: facts.theme,
    objective: facts.objective,
    start_eval: evalText(facts.start_cp, null),
    final_eval: evalText(facts.final_cp, facts.final_mate),
    user_moves_san: facts.user_moves_san,
    engine_moves_san: facts.engine_moves_san,
    result: facts.result,
    player_band: band,
  };
  const allowed = [...facts.user_moves_san, ...facts.engine_moves_san];
  const result = await grounded<Debrief>({
    kind: 'scenario_debrief',
    facts: modelFacts,
    system: debriefSystem(band),
    schemaName: 'scenario_debrief',
    schema: debriefSchema,
    maxTokens: 250,
    fields: ['verdict', 'key_moment', 'tip'],
    valid: (d) => allMovesAllowed([d.verdict, d.key_moment, d.tip], allowed),
    template: () => debriefTemplate(facts),
  });
  return { debrief: result.value, source: result.source };
}
