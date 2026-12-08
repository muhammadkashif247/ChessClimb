// Plain advice per weakness key, used by the no-key note and the coach chips. Labels come from lib/labels.
import { humanize, WEAKNESS_LABELS } from '@/lib/labels';
import type { WeaknessKey } from '@/lib/types';
import type { ActionId } from './actions';

export type Advice = { label: string; tip: string; action: ActionId };

const ADVICE: Record<WeaknessKey, { tip: string; action: ActionId }> = {
  piece_safety: { tip: 'Before each move, check what your move leaves undefended.', action: 'mistakes' },
  time_use: { tip: 'Spend more time on the critical moves and less on the simple ones.', action: 'drill' },
  resigning: { tip: 'Play on while there is still a fight. Many lost positions swing back.', action: 'losses' },
  conversion: { tip: 'When ahead, trade pieces and keep your king safe before you push.', action: 'puzzles' },
  opening: { tip: 'Learn the main idea behind the first few moves of your openings.', action: 'openings' },
  tactics_vision: { tip: 'Before each move, check forks, pins and hanging pieces on both sides.', action: 'puzzles' },
  transfer: { tip: 'Look for the puzzle idea you practised in your own games.', action: 'scenarios' },
};

const FALLBACK: { tip: string; action: ActionId } = {
  tip: 'Review your recent games and find the move where the game turned.',
  action: 'losses',
};

export function weaknessAdvice(key: string): Advice {
  const known = Object.prototype.hasOwnProperty.call(ADVICE, key) ? ADVICE[key as WeaknessKey] : FALLBACK;
  const label = Object.prototype.hasOwnProperty.call(WEAKNESS_LABELS, key)
    ? WEAKNESS_LABELS[key as WeaknessKey]
    : humanize(key);
  return { label, ...known };
}
