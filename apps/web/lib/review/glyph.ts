// Annotation glyphs (spec 20 §5): the universal NAG symbols, drawn in our palette. Words are ours, not chess.com's.
import type { Label } from '@/lib/engine/win';
import type { LiveMove } from './types';

export type GlyphKind = Label | 'brilliant';

export const GLYPH_WORDS: Record<GlyphKind, string> = {
  brilliant: 'Brilliant',
  best: 'Best',
  good: 'Good',
  inaccuracy: 'Inaccuracy',
  mistake: 'Mistake',
  blunder: 'Blunder',
};

// The symbol inside the badge. Good moves have none.
export const GLYPH_TEXT: Record<GlyphKind, string | null> = {
  brilliant: '!!',
  best: '!',
  good: null,
  inaccuracy: '?!',
  mistake: '?',
  blunder: '??',
};

export function kindOf(move: Pick<LiveMove, 'label' | 'brilliant'>): GlyphKind {
  return move.brilliant ? 'brilliant' : move.label;
}

export function hasGlyph(kind: GlyphKind): boolean {
  return GLYPH_TEXT[kind] !== null;
}
