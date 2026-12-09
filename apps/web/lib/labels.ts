// Human-readable text for contract keys: game tags, weakness keys, move labels, loss methods, results.
import type { MoveAnalysis, WeaknessKey } from './types';

// Turns a snake_case key into a sentence: "some_key" becomes "Some key".
export function humanize(key: string): string {
  const text = key.replace(/_/g, ' ').trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const TAG_LABELS: Partial<Record<string, string>> = {
  hung_piece: 'Hanging piece',
  missed_mate: 'Missed a mate',
  missed_tactic: 'Missed tactic',
  opening_error: 'Opening mistake',
  fast_blunder: 'Blundered while moving fast',
  early_resign: 'Resigned too early',
  failed_conversion: 'Failed to convert',
  unused_clock_loss: 'Lost with time left on the clock',
  early_loss: 'Early loss',
};

export function tagLabel(tag: string): string {
  return TAG_LABELS[tag] ?? humanize(tag);
}

export const WEAKNESS_LABELS: Record<WeaknessKey, string> = {
  piece_safety: 'Piece safety',
  time_use: 'Time management',
  resigning: 'Resigning too early',
  conversion: 'Conversion',
  opening: 'Opening play',
  tactics_vision: 'Tactics',
};

export type MoveLabel = MoveAnalysis['label'];

export const MOVE_LABELS: Record<MoveLabel, string> = {
  best: 'Best',
  good: 'Good',
  inaccuracy: 'Inaccuracy',
  mistake: 'Mistake',
  blunder: 'Blunder',
};

// Dot colour for each move label. The text next to it says the same thing.
export const MOVE_DOT: Record<MoveLabel, string> = {
  best: 'bg-accent',
  good: 'bg-subtle',
  inaccuracy: 'bg-inaccuracy',
  mistake: 'bg-mistake',
  blunder: 'bg-blunder',
};

const LOSS_LABELS: Partial<Record<string, string>> = {
  resigned: 'Resigned',
  checkmated: 'Checkmated',
  timeout: 'Ran out of time',
  abandoned: 'Abandoned',
};

export function lossMethodLabel(code: string): string {
  return LOSS_LABELS[code] ?? humanize(code);
}

// The one result-word map: game rows, scenario groups and review headers all use it.
export const RESULT_LABELS: Partial<Record<string, string>> = {
  win: 'Won',
  loss: 'Lost',
  draw: 'Draw',
};

// Piece names in plain English, keyed by the FEN/UCI piece letter (lower case).
export const PIECE_NAMES: Record<string, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};
