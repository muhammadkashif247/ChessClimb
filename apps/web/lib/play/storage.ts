// localStorage for /play: the game in progress (cc:play:current) and the finished game for review (cc:play:last).
import type { LiveGame } from '@/lib/review/types';
import type { Color } from './game';

export type SavedGame = {
  strength: number;
  color: Color;
  takebacks: boolean;
  moves_uci: string[];
  hints: number;
  started_at: string;
  resigned?: boolean;
};

// The finished game, as a LiveGame plus the start time that keys its review cache.
export type LastGame = LiveGame & { started_at: string };

const CURRENT = 'cc:play:current';
const LAST = 'cc:play:last';

const isColor = (v: unknown): v is Color => v === 'white' || v === 'black';
const isStringArray = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

// A saved game with the wrong shape is ignored, so a bad value never blocks a new game.
export function parseSavedGame(value: unknown): SavedGame | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Partial<Record<keyof SavedGame, unknown>>;
  if (
    typeof v.strength !== 'number' ||
    !isColor(v.color) ||
    typeof v.takebacks !== 'boolean' ||
    !isStringArray(v.moves_uci) ||
    typeof v.hints !== 'number' ||
    typeof v.started_at !== 'string' ||
    (v.resigned !== undefined && typeof v.resigned !== 'boolean')
  ) {
    return null;
  }
  return {
    strength: v.strength,
    color: v.color,
    takebacks: v.takebacks,
    moves_uci: v.moves_uci,
    hints: v.hints,
    started_at: v.started_at,
    ...(v.resigned === undefined ? {} : { resigned: v.resigned }),
  };
}

function read(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the game still plays, it just does not resume on reload.
  }
}

export function loadCurrent(): SavedGame | null {
  return parseSavedGame(read(CURRENT));
}

export function saveCurrent(game: SavedGame): void {
  write(CURRENT, game);
}

export function clearCurrent(): void {
  try {
    window.localStorage.removeItem(CURRENT);
  } catch {
    // Storage blocked: nothing to clear.
  }
}

export function loadLast(): LastGame | null {
  const value = read(LAST);
  if (typeof value !== 'object' || value === null) return null;
  const g = value as Partial<Record<keyof LastGame, unknown>>;
  const player = (p: unknown) => typeof p === 'object' && p !== null && typeof (p as { username?: unknown }).username === 'string';
  if (
    typeof g.started_at !== 'string' ||
    !isStringArray(g.moves_uci) ||
    typeof g.end_time !== 'string' ||
    !isColor(g.color) ||
    typeof g.result !== 'string' ||
    !player(g.white) ||
    !player(g.black)
  ) {
    return null;
  }
  return value as LastGame;
}

export function saveLast(game: LastGame): void {
  write(LAST, game);
}
