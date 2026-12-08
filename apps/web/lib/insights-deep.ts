// Pure helpers for the "Under the hood" insights panel (spec 13 §7).
import type { DeepInsights, HourBucket } from './types/deep';

export type PhaseKey = keyof DeepInsights['phases'];
export const PHASE_KEYS: PhaseKey[] = ['opening', 'middlegame', 'endgame'];
export const MIN_BLOCK_GAMES = 5;

// Moves the UTC hour buckets into the browser's local hours.
// ponytail: one current offset for all games; DST and half-hour zones are off by up to an hour
export function shiftHours(hours: HourBucket[], offsetMinutes: number): HourBucket[] {
  const shift = Math.round(offsetMinutes / 60);
  const out: HourBucket[] = Array.from({ length: 24 }, (_, hour) => ({ hour, games: 0, win: 0, loss: 0, draw: 0 }));
  for (const h of hours) {
    const local = (((h.hour + shift) % 24) + 24) % 24;
    const bucket = out[local];
    bucket.games += h.games;
    bucket.win += h.win;
    bucket.loss += h.loss;
    bucket.draw += h.draw;
  }
  return out;
}

export type BlockKey = 'night' | 'morning' | 'afternoon' | 'evening';
export type Block = { key: BlockKey; label: string; games: number; win: number; winRate: number | null };

const BLOCK_RANGES: { key: BlockKey; label: string; from: number; to: number }[] = [
  { key: 'night', label: 'Night (0–5)', from: 0, to: 5 },
  { key: 'morning', label: 'Morning (6–11)', from: 6, to: 11 },
  { key: 'afternoon', label: 'Afternoon (12–17)', from: 12, to: 17 },
  { key: 'evening', label: 'Evening (18–23)', from: 18, to: 23 },
];

// Four time-of-day blocks over local hours. winRate is null until a block has MIN_BLOCK_GAMES games.
export function blocks(hours: HourBucket[]): Block[] {
  return BLOCK_RANGES.map(({ key, label, from, to }) => {
    let games = 0;
    let win = 0;
    for (const h of hours) {
      if (h.hour >= from && h.hour <= to) {
        games += h.games;
        win += h.win;
      }
    }
    return { key, label, games, win, winRate: games >= MIN_BLOCK_GAMES ? win / games : null };
  });
}

// The phase with the lowest accuracy among phases that have moves. null when no phase has moves.
export function weakestPhase(phases: DeepInsights['phases']): PhaseKey | null {
  let weakest: PhaseKey | null = null;
  let lowest = Infinity;
  for (const key of PHASE_KEYS) {
    const p = phases[key];
    if (p.moves > 0 && p.accuracy !== null && p.accuracy < lowest) {
      lowest = p.accuracy;
      weakest = key;
    }
  }
  return weakest;
}
