// Pure logic for the board vision trainer: square picks, side choice, name checks and best-score storage.
export const ROUND_SECONDS = 30;
export const EMPTY_FEN = '8/8/8/8/8/8/8/8 w - - 0 1';

export type Side = 'white' | 'black';
export type SideChoice = Side | 'random';
// find: the user clicks the named square. name: the user types the highlighted square.
export type VisionMode = 'find' | 'name';

const FILES = 'abcdefgh';
export const SQUARES: string[] = [...FILES].flatMap((f) => [1, 2, 3, 4, 5, 6, 7, 8].map((r) => `${f}${r}`));

// A random square, never the one just asked for. Picks from the other 63 directly, so it cannot loop.
export function pickSquare(last: string | null, rng: () => number = Math.random): string {
  const pool = SQUARES.filter((s) => s !== last);
  return pool[Math.floor(rng() * pool.length)];
}

export function resolveSide(choice: SideChoice, rng: () => number = Math.random): Side {
  if (choice !== 'random') return choice;
  return rng() < 0.5 ? 'white' : 'black';
}

// "  E4 " counts as "e4". Anything else (including an empty box) is not a square name.
export function isSquareGuess(input: string, target: string): boolean {
  return input.trim().toLowerCase() === target;
}

export const bestKey = (mode: VisionMode, side: Side): string => `cc:vision:best:${mode}:${side}`;
// Before modes existed the best was keyed by side only. The find-mode best still reads it.
const legacyBestKey = (side: Side): string => `cc:vision:best:${side}`;

export function loadBest(store: Pick<Storage, 'getItem'>, mode: VisionMode, side: Side): number {
  const raw = store.getItem(bestKey(mode, side)) ?? (mode === 'find' ? store.getItem(legacyBestKey(side)) : null);
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : 0;
}

// Keeps the score when it beats the stored best. Returns the best after the round.
export function saveBest(
  store: Pick<Storage, 'getItem' | 'setItem'>,
  mode: VisionMode,
  side: Side,
  score: number,
): number {
  const best = loadBest(store, mode, side);
  if (score <= best) return best;
  store.setItem(bestKey(mode, side), String(score));
  return score;
}
