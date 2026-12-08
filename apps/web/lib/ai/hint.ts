// Puzzle hint steps 1 and 2 in one sentence (spec 12 §3). Stockfish is not involved: the facts are the
// themes, the piece and its square. The AI may name only that square, never a move.
import type { HintSteps } from '@/lib/puzzle-hints';
import { grounded } from './grounded';
import { explainSystem } from './prompts';
import { allMovesAllowed } from './validate';

export const HINT_MAX = 160;

type HintText = { hint: string };

export function hintTemplate(h: HintSteps): HintText {
  return { hint: `${h.idea} ${h.where}` };
}

const hintSchema = {
  type: 'object',
  properties: { hint: { type: 'string' } },
  required: ['hint'],
  additionalProperties: false,
};

function hintSystem(band: string): string {
  return (
    `${explainSystem(band)} Reply as JSON with one field, hint: one short sentence that gives the idea and says ` +
    `which piece to move and the square it stands on. Do not name the square it moves to or any move. At most ${HINT_MAX} characters.`
  );
}

/** Length cap, and no SAN move: the only square allowed is the piece's own square. */
export function passesHintChecks(text: string, square: string): boolean {
  return text.trim() !== '' && text.length <= HINT_MAX && allMovesAllowed([text], [square]);
}

export async function hintSentence(h: HintSteps, band: string): Promise<{ text: string; source: 'ai' | 'template' }> {
  const result = await grounded<HintText>({
    kind: 'puzzle_hint',
    facts: { themes: h.themes, piece: h.piece, square: h.square, band },
    system: hintSystem(band),
    schemaName: 'puzzle_hint',
    schema: hintSchema,
    maxTokens: 120,
    fields: ['hint'],
    valid: (v) => passesHintChecks(v.hint, h.square),
    template: () => hintTemplate(h),
  });
  return { text: result.value.hint, source: result.source };
}
