// Text and links for "where this puzzle came from" (spec 16 §1.2). Evals are in the user's view.
import type { PuzzleOrigin } from './types';

const MINUS = '−';

// "9 Dec 2026", from the game's end time.
export function originDate(endTime: string): string {
  return new Date(endTime).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function originHeader(o: PuzzleOrigin): string {
  return `Your game vs ${o.opp_username} · ${originDate(o.end_time)} · move ${o.move_no}`;
}

// The line under the header, before the user solves it.
export function originPrompt(o: PuzzleOrigin): string {
  if (o.kind === 'win') return `You played ${o.played_san} here. Find the stronger move.`;
  return `You played ${o.played_san} here and it cost you. Find the move that holds.`;
}

function cpText(cp: number): string {
  const pawns = cp / 100;
  const sign = pawns > 0 ? '+' : pawns < 0 ? MINUS : '';
  return `${sign}${Math.abs(pawns).toFixed(1)}`;
}

function mateText(mate: number): string {
  return mate < 0 ? `${MINUS}M${-mate}` : `M${mate}`;
}

function evalText(cp: number | null, mate: number | null): string | null {
  if (mate !== null) return mateText(mate);
  if (cp !== null) return cpText(cp);
  return null;
}

// "+1.5 → −2.1", or null when either side has no eval.
export function evalChange(o: PuzzleOrigin): string | null {
  const before = evalText(o.cp_before, o.mate_before);
  const after = evalText(o.cp_after, o.mate_after);
  return before === null || after === null ? null : `${before} → ${after}`;
}

// The reveal after solving or failing: what was played, the swing, and the best move.
export function originReveal(o: PuzzleOrigin): string {
  const change = evalChange(o);
  const played = change ? `${o.played_san} (${change})` : o.played_san;
  return `You played ${played}. Best was ${o.best_san}.`;
}

// The review page's ?ply is a position index (0 = start). The user's move has 0-based ply index p
// (white at even plies, black at odd ones) and is shown at position p + 1.
export function reviewPly(o: PuzzleOrigin): number {
  return 2 * (o.move_no - 1) + (o.color === 'black' ? 1 : 0) + 1;
}

export function reviewHref(o: PuzzleOrigin): string {
  return `/review/${o.game_id}?ply=${reviewPly(o)}`;
}
