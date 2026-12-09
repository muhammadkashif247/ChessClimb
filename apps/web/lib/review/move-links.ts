// "move N" references in an assistant reply, turned into jump targets (spec 18 move links).
import type { Side } from './score';

const MOVE = /\bmove (\d{1,3})\b/gi;

export type ReplyPart = { text: string; move?: number };

/** Splits reply text into plain runs and "move N" references, in order. */
export function moveParts(text: string): ReplyPart[] {
  const parts: ReplyPart[] = [];
  let last = 0;
  for (const m of text.matchAll(MOVE)) {
    const at = m.index ?? 0;
    if (at > last) parts.push({ text: text.slice(last, at) });
    parts.push({ text: m[0], move: Number(m[1]) });
    last = at + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

/** The ply after the user's move N (white: 2N-1, black: 2N), or null when the game has no such move. */
export function plyAfterMove(move: number, color: Side, lastPly: number): number | null {
  if (move < 1) return null;
  const ply = color === 'white' ? 2 * move - 1 : 2 * move;
  return ply <= lastPly ? ply : null;
}
