import { takeCached, readBatch, type PuzzleSource } from '@/lib/offline';
import type { Puzzle } from '@/lib/types';

export const BATCH_N = 10;
export const OWN_EMPTY_TEXT = 'No puzzles yet. Sync and let your games be analysed; each mistake becomes a puzzle.';
export const LIBRARY_EMPTY_TEXT = 'No extra puzzles for you right now. Try again later.';

// Offline: the saved batch. An own theme is filtered strictly, so no other puzzle can stand in for it.
export function offlineItems(source: PuzzleSource, theme: string): Puzzle[] {
  if (theme && source === 'own') {
    return (readBatch(source)?.items ?? []).filter((p) => p.themes.includes(theme)).slice(0, BATCH_N);
  }
  return takeCached(source, BATCH_N);
}
