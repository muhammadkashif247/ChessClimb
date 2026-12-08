// Browser analysis runner (spec 09 "Analysis"): replays queued games, evaluates every position on this
// device and posts the evals. One tab works at a time (navigator.locks 'cc-analysis').
import { useEffect, useSyncExternalStore } from 'react';
import { clientApi } from '@/lib/client-api';
import { applyUci } from '@/lib/chess';
import { getEngine, type Engine } from '@/lib/engine/engine';
import { reviewActive } from '@/lib/review/active';
import type { AnalysisQueue, AnalysisQueueItem, Eval, SyncStatusResponse } from '@/lib/types';

export const BACKOFF_MS = 30_000;
const QUEUE_SIZE = 3;
const LOCK_NAME = 'cc-analysis';

export type AnalysisProgress = {
  deepDone: number;
  deepTotal: number | null; // null until the first status read
  deepRemaining: number;
  running: boolean;
};

export type AnalysisApi = {
  get<T>(path: string): Promise<T>;
  post(path: string, body: unknown): Promise<unknown>;
};

export type AnalysisDeps = {
  api: AnalysisApi;
  engine: Pick<Engine, 'evaluate'>;
  sleep: (ms: number) => Promise<void>;
  waitVisible: () => Promise<void>;
  report: (patch: Partial<AnalysisProgress>) => void;
};

// FENs for the start and after every move: ply_count + 1 positions (spec 09).
export function positionsOf(item: Pick<AnalysisQueueItem, 'start_fen' | 'moves_uci'>): string[] {
  const fens = [item.start_fen];
  for (const uci of item.moves_uci) {
    const next = applyUci(fens[fens.length - 1], uci);
    if (next === null) throw new Error(`illegal move ${uci} in queued game`);
    fens.push(next);
  }
  return fens;
}

// Null when a live review started first: the game is left for a later pass, and nothing is posted.
async function analyseGame(item: AnalysisQueueItem, deps: AnalysisDeps): Promise<Eval[] | null> {
  const evals: Eval[] = [];
  for (const fen of positionsOf(item)) {
    await deps.waitVisible();
    if (reviewActive()) return null;
    evals.push(await deps.engine.evaluate(fen, { nodes: item.nodes }));
  }
  return evals;
}

const MAX_FAILS = 2;

// Failed attempts per game, kept for the session. A game at MAX_FAILS is skipped so it cannot block the queue.
const bad = new Map<string, number>();
const failCount = (gameId: string) => bad.get(gameId) ?? 0;

// Works the queue until it is empty. A failed status or queue read waits BACKOFF_MS and tries again.
// A failed game is counted and skipped on the next item, so the others still get posted.
export async function drainAnalysis(deps: AnalysisDeps): Promise<void> {
  for (;;) {
    await deps.waitVisible();
    let queue: AnalysisQueue;
    let deepDone: number;
    let deepRemaining: number;
    try {
      const status = await deps.api.get<SyncStatusResponse>('/sync/status');
      deepDone = status.analysis.done;
      deps.report({ deepDone, deepTotal: status.analysis.total });

      const exhausted = [...bad.values()].filter((count) => count >= MAX_FAILS).length;
      queue = await deps.api.get<AnalysisQueue>(`/analysis/queue?n=${QUEUE_SIZE + exhausted}`);
      deepRemaining = queue.deep_remaining;
      deps.report({ deepRemaining });
    } catch {
      await deps.sleep(BACKOFF_MS);
      continue;
    }
    if (queue.items.length === 0) return;

    const todo = queue.items.filter((item) => failCount(item.game_id) < MAX_FAILS);
    if (todo.length === 0) return;

    for (const item of todo) {
      try {
        const evals = await analyseGame(item, deps);
        if (evals === null) return;
        await deps.api.post(`/analysis/${encodeURIComponent(item.game_id)}`, { evals });
      } catch {
        bad.set(item.game_id, failCount(item.game_id) + 1);
        continue;
      }
      deepDone += 1;
      deepRemaining = Math.max(0, deepRemaining - 1);
      deps.report({ deepDone, deepRemaining });
    }
  }
}

// ---- Module state shared by the pill and the runner ----

let progress: AnalysisProgress = { deepDone: 0, deepTotal: null, deepRemaining: 0, running: false };
const listeners = new Set<() => void>();

function update(patch: Partial<AnalysisProgress>): void {
  progress = { ...progress, ...patch };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getProgress = () => progress;

export function useAnalysisProgress(): AnalysisProgress {
  return useSyncExternalStore(subscribe, getProgress, getProgress);
}

export function waitVisible(): Promise<void> {
  if (typeof document === 'undefined' || !document.hidden) return Promise.resolve();
  return new Promise((resolve) => {
    const onChange = () => {
      if (document.hidden) return;
      document.removeEventListener('visibilitychange', onChange);
      resolve();
    };
    document.addEventListener('visibilitychange', onChange);
  });
}

function liveDeps(): AnalysisDeps {
  return {
    api: {
      get: <T>(path: string) => clientApi<T>(path),
      post: (path, body) => clientApi(path, { method: 'POST', body }),
    },
    engine: getEngine(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    waitVisible,
    report: update,
  };
}

// Lock held by another tab: try again later instead of waiting on it.
const LOCK_RETRY_MS = 30_000;

async function runLocked(): Promise<void> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  if (!locks) {
    await drainAnalysis(liveDeps());
    return;
  }
  await locks.request(LOCK_NAME, { ifAvailable: true }, async (lock) => {
    if (lock) await drainAnalysis(liveDeps());
    else setTimeout(kickAnalysis, LOCK_RETRY_MS);
  });
}

let running = false;
let again = false;

// Starts a drain, or queues one more pass when a drain is already running (e.g. after a sync adds games).
export function kickAnalysis(): void {
  if (running) {
    again = true;
    return;
  }
  running = true;
  update({ running: true });
  void (async () => {
    do {
      again = false;
      await runLocked().catch(() => undefined);
    } while (again);
    running = false;
    update({ running: false });
  })();
}

// Mounted once in the app layout. Starts the runner and reads its progress.
export function useAnalysisRunner(): AnalysisProgress {
  useEffect(() => {
    kickAnalysis();
  }, []);
  return useAnalysisProgress();
}
