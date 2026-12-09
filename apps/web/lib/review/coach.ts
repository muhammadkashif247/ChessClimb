// Plain chess sentences for the review's coach line. Numbers are signed pawns from the mover's side, "−" for minus.
import { formatEval } from '@/lib/format';
import type { Eval } from '@/lib/types/analysis';
import { kindOf, type GlyphKind } from './glyph';
import type { LiveMove } from './types';

const SENTENCE: Record<GlyphKind, (san: string) => string> = {
  brilliant: (san) => `${san} is a brilliant move.`,
  best: (san) => `${san} is the best move.`,
  good: (san) => `${san} is a good move.`,
  inaccuracy: (san) => `${san} is an inaccuracy.`,
  mistake: (san) => `${san} is a mistake.`,
  blunder: (san) => `${san} is a blunder.`,
};

// "Qd6 is an inaccuracy. Best was Nc6." or "Nf3 is the best move."
export function coachSentence(move: LiveMove): string {
  const first = SENTENCE[kindOf(move)](move.played_san);
  return move.best_san && move.best_san !== move.played_san ? `${first} Best was ${move.best_san}.` : first;
}

export function signed(text: string): string {
  return text.replace(/^-/, '−');
}

// "+1.2 → −2.4": the mover's evaluation before and after the move.
export function evalLine(move: LiveMove): string {
  const before = signed(formatEval(move.cp_before, move.mate_before));
  const after = signed(formatEval(move.cp_after, move.mate_after));
  return `${before} → ${after}`;
}

// White's evaluation at a position, for the eval bar. `fen` gives the side to move the engine scored.
export function whiteEvalLabel(fen: string, e: Eval | undefined): string {
  if (!e) return '—';
  const sign = fen.split(' ')[1] === 'b' ? -1 : 1;
  return signed(formatEval(e.cp === null ? null : sign * e.cp, e.mate === null ? null : sign * e.mate));
}
