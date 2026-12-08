// Pure logic for the board vision trainer: square picks, side choice and best-score storage.
export const ROUND_SECONDS = 30;
export const EMPTY_FEN = '8/8/8/8/8/8/8/8 w - - 0 1';

export type Side = 'white' | 'black';
export type SideChoice = Side | 'random';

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

export const bestKey = (side: Side): string => `cc:vision:best:${side}`;

export function loadBest(store: Pick<Storage, 'getItem'>, side: Side): number {
  const n = Number(store.getItem(bestKey(side)));
  return Number.isInteger(n) && n > 0 ? n : 0;
}

// Keeps the score when it beats the stored best. Returns the best after the round.
export function saveBest(store: Pick<Storage, 'getItem' | 'setItem'>, side: Side, score: number): number {
  const best = loadBest(store, side);
  if (score <= best) return best;
  store.setItem(bestKey(side), String(score));
  return score;
}
