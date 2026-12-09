// The live analysis state for the panel and the pill (spec 15 §2). Updates are throttled to about 4 a second.
import { useSyncExternalStore } from 'react';
import { createRate, estimateEta } from './progress-math';

export type AnalysisProgress = {
  deepDone: number;
  deepTotal: number | null; // null until the first status read
  deepRemaining: number;
  running: boolean;
  paused: null | 'hidden' | 'review' | 'user';
  workers: number;
  maxWorkers: number;
  nodes: number;
  reasons: string[];
  current: { gameId: string; label: string; done: number; total: number }[];
  positionsPerSecond: number | null;
  etaSeconds: number | null;
};

export const initialProgress: AnalysisProgress = {
  deepDone: 0,
  deepTotal: null,
  deepRemaining: 0,
  running: false,
  paused: null,
  workers: 0,
  maxWorkers: 0,
  nodes: 0,
  reasons: [],
  current: [],
  positionsPerSecond: null,
  etaSeconds: null,
};

export const THROTTLE_MS = 250;

let draft: AnalysisProgress = initialProgress;
let snapshot: AnalysisProgress = initialProgress;
let lastEmit = Number.NEGATIVE_INFINITY;
let timer: ReturnType<typeof setTimeout> | null = null;
const rate = createRate();
const listeners = new Set<() => void>();

function emit(): void {
  lastEmit = Date.now();
  if (snapshot === draft) return;
  snapshot = draft;
  for (const listener of listeners) listener();
}

// Emits now when the last emit was long enough ago, else once at the end of the throttle window.
function schedule(): void {
  const wait = lastEmit + THROTTLE_MS - Date.now();
  if (wait <= 0) {
    emit();
    return;
  }
  timer ??= setTimeout(() => {
    timer = null;
    emit();
  }, wait);
}

// Merges a patch into the state and recomputes the speed and time-left from the positions finished so far.
export function reportProgress(patch: Partial<AnalysisProgress>): void {
  const merged = { ...draft, ...patch };
  const perSecond = rate.perSecond(Date.now());
  draft = {
    ...merged,
    positionsPerSecond: perSecond,
    etaSeconds: estimateEta(
      merged.deepRemaining,
      merged.current.map((c) => c.done),
      perSecond,
    ),
  };
  schedule();
}

// Counts positions the engines finished (cache hits are not counted: they cost no time).
export function countPositions(count = 1): void {
  rate.add(Date.now(), count);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = () => snapshot;

// Same rule as sync.ts: hydrate with the idle value so server and client markup match.
const getServerSnapshot = () => initialProgress;

export function useAnalysisProgress(): AnalysisProgress {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
