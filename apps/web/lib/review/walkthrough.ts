// One plain sentence per move for the coach walkthrough (spec 13 section 8). Percentages are the mover's.
import type { LiveMove } from './types';

const LOSS_NAMES: Record<Exclude<LiveMove['label'], 'best' | 'good'>, string> = {
  inaccuracy: 'an inaccuracy',
  mistake: 'a mistake',
  blunder: 'a blunder',
};

export function moveSentence(move: LiveMove): string {
  const san = move.played_san;
  if (move.label === 'best') return `${san} is the engine’s top choice.`;
  if (move.label === 'good') return `${san} keeps the balance.`;
  const before = Math.round(move.win_before);
  const after = Math.round(move.win_after);
  return `${san} is ${LOSS_NAMES[move.label]}: the win chance goes from ${before}% to ${after}%. Better was ${move.best_san}.`;
}
