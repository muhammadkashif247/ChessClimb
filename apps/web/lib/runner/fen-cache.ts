// Session cache of evals by position (spec 15 §2). A position reached at another move number is the same key.
import type { Eval } from '@/lib/types/analysis';

export const CACHE_CAP = 5000;

// The FEN without its halfmove and fullmove counters.
export function fenKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ');
}

export type FenCache = {
  readonly size: number;
  get(fen: string): Eval | undefined;
  set(fen: string, ev: Eval): void;
  clear(): void;
};

// Evicts the oldest entry (first inserted) once the cap is passed.
export function createFenCache(cap: number = CACHE_CAP): FenCache {
  const map = new Map<string, Eval>();
  return {
    get size() {
      return map.size;
    },
    get: (fen) => map.get(fenKey(fen)),
    clear: () => map.clear(),
    set(fen, ev) {
      map.set(fenKey(fen), ev);
      while (map.size > cap) {
        const oldest = map.keys().next().value;
        if (oldest === undefined) break;
        map.delete(oldest);
      }
    },
  };
}
