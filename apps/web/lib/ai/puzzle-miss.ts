// "Why didn't that work?" (spec 12 §3). Stockfish supplies the refutation and the win drop; the AI only words
// them, and may name only the played move, the puzzle move and the refutation line.
import { pvToSan } from '@/components/train-engine';
import { applyUci, uciToSan } from '@/lib/chess';
import type { Solve } from '@/lib/puzzle-solve';
import { getEngine } from '@/lib/engine/engine';
import { winDrop } from '@/lib/engine/win';
import type { Puzzle } from '@/lib/types';
import { grounded } from './grounded';
import { explainSystem } from './prompts';
import { allMovesAllowed, numbersFromFacts } from './validate';

const CHECK_NODES = 200_000;
const MAX_TEXT = 300;

export type MissFacts = {
  played_san: string;
  best_san: string;
  // The engine's refutation after the wrong move, from the opponent's view.
  pv_san: string[];
  // Win chance the mover gave up, in whole percent (negative when the wrong move was as good).
  win_drop: number;
  band: string;
  themes: string[];
};

export type Miss = { what_went_wrong: string; better_idea: string };

/** Facts for a wrong move at `solve.fen`, or null when the move is not legal there. */
export async function missFacts(
  fenBefore: string,
  wrongUci: string,
  puzzle: Puzzle,
  solve: Solve,
  band: string,
): Promise<MissFacts | null> {
  const played_san = uciToSan(fenBefore, wrongUci);
  const after = applyUci(fenBefore, wrongUci);
  const bestUci = puzzle.moves[solve.next];
  const best_san = bestUci ? uciToSan(fenBefore, bestUci) : null;
  if (!played_san || !after || !best_san) return null;

  const engine = getEngine();
  const before = await engine.evaluate(fenBefore, { nodes: CHECK_NODES });
  const reply = await engine.evaluate(after, { nodes: CHECK_NODES });
  return {
    played_san,
    best_san,
    pv_san: pvToSan(after, reply.pv_uci),
    win_drop: Math.round(winDrop(before, reply)),
    band,
    themes: puzzle.themes,
  };
}

const missSchema = {
  type: 'object',
  properties: { what_went_wrong: { type: 'string' }, better_idea: { type: 'string' } },
  required: ['what_went_wrong', 'better_idea'],
  additionalProperties: false,
};

export function missTemplate(f: MissFacts): Miss {
  const reply = f.pv_san[0];
  const what =
    f.win_drop <= 0
      ? `${f.played_san} also keeps your chances, so it was not a clear mistake.`
      : reply
        ? `${f.played_san} lets the opponent play ${reply}.`
        : `${f.played_san} gives up your winning chances.`;
  return { what_went_wrong: what, better_idea: `The puzzle move was ${f.best_san}.` };
}

/** Length caps, and every SAN must be the played move, the puzzle move or the refutation line. */
export function passesMissChecks(m: Miss, f: MissFacts): boolean {
  const texts = [m.what_went_wrong, m.better_idea];
  if (!texts.every((t) => t.trim() !== '' && t.length <= MAX_TEXT)) return false;
  if (!allMovesAllowed(texts, [f.played_san, f.best_san, ...f.pv_san])) return false;
  return numbersFromFacts(texts, f);
}

export async function explainMiss(facts: MissFacts): Promise<{ miss: Miss; source: 'ai' | 'template' }> {
  const result = await grounded<Miss>({
    kind: 'puzzle_miss',
    facts,
    system: `${explainSystem(facts.band)} Reply as JSON with what_went_wrong and better_idea.`,
    schemaName: 'puzzle_miss',
    schema: missSchema,
    maxTokens: 250,
    fields: ['what_went_wrong', 'better_idea'],
    valid: (m) => passesMissChecks(m, facts),
    template: () => missTemplate(facts),
  });
  return { miss: result.value, source: result.source };
}
