// The parallel queue drain (spec 15 §2). Each active engine slot takes the next game, and each game is posted
// as soon as it finishes. A failed status or queue read waits BACKOFF_MS and tries again.
import { applyUci } from '@/lib/chess';
import type { Engine } from '@/lib/engine/engine';
import type { AnalysisQueue, AnalysisQueueItem, Eval, SyncStatusResponse } from '@/lib/types';
import type { FenCache } from './fen-cache';
import { gameLabel } from './progress-math';
import type { AnalysisProgress } from './store';
import type { GateResult } from './gate';

export const BACKOFF_MS = 30_000;
const MAX_FAILS = 2;
const SLOT_POLL_MS = 1000;

export type AnalysisApi = {
  get<T>(path: string): Promise<T>;
  post(path: string, body: unknown): Promise<unknown>;
};

export type AnalysisDeps = {
  api: AnalysisApi;
  engineFor: (slot: number) => Pick<Engine, 'evaluate'>;
  workers: () => number; // engines allowed to take a game now
  maxWorkers: () => number; // slots started per batch
  nodes: () => number;
  cache: FenCache;
  gate: () => Promise<GateResult>; // 'yield' when a user pause or hidden tab means the drain should return
  sleep: (ms: number) => Promise<void>;
  report: (patch: Partial<AnalysisProgress>) => void;
  evaluated: () => void; // one engine evaluation finished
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

// Failed attempts per game, kept for the session. A game at MAX_FAILS is skipped so it cannot block the queue.
const bad = new Map<string, number>();
const failCount = (gameId: string) => bad.get(gameId) ?? 0;

type Row = AnalysisProgress['current'][number];
type Counts = { deepDone: number; deepRemaining: number };
type Batch = { deps: AnalysisDeps; pending: AnalysisQueueItem[]; rows: Map<string, Row>; counts: Counts; yielded: boolean };

// An engine that was terminated (pool shrink, idle timeout) or a slot past the pool's size: not the game's fault.
const engineGone = (err: unknown) =>
  err instanceof RangeError || (err instanceof Error && err.message === 'engine terminated');

export async function drainAnalysis(deps: AnalysisDeps): Promise<void> {
  const counts: Counts = { deepDone: 0, deepRemaining: 0 };
  for (;;) {
    if ((await deps.gate()) === 'yield') return;
    let queue: AnalysisQueue;
    try {
      const status = await deps.api.get<SyncStatusResponse>('/sync/status');
      counts.deepDone = status.analysis.done;
      deps.report({ deepDone: counts.deepDone, deepTotal: status.analysis.total });
      const exhausted = [...bad.values()].filter((count) => count >= MAX_FAILS).length;
      queue = await deps.api.get<AnalysisQueue>(`/analysis/queue?n=${deps.maxWorkers() * 2 + exhausted}`);
      counts.deepRemaining = queue.deep_remaining;
      deps.report({ deepRemaining: counts.deepRemaining });
    } catch {
      await deps.sleep(BACKOFF_MS);
      continue;
    }
    if (queue.items.length === 0) return;

    const pending = queue.items.filter((item) => failCount(item.game_id) < MAX_FAILS);
    if (pending.length === 0) return;

    const batch: Batch = { deps, pending, rows: new Map(), counts, yielded: false };
    const slots = Array.from({ length: Math.max(1, deps.maxWorkers()) }, (_, slot) => runSlot(slot, batch));
    await Promise.all(slots);
    if (batch.yielded) return;
  }
}

// A slot above the active count waits, so a worker added mid-batch can still take games.
// Stops when the batch is empty, the drain yielded, or this slot's game said to stop (see runGame).
async function runSlot(slot: number, batch: Batch): Promise<void> {
  for (;;) {
    if (batch.yielded || batch.pending.length === 0) return;
    if (slot >= batch.deps.workers()) {
      await batch.deps.sleep(SLOT_POLL_MS);
      continue;
    }
    const item = batch.pending.shift();
    if (!item) return;
    if (!(await runGame(item, slot, batch))) return;
  }
}

// Returns false when the slot should stop (see runSlot). A game cut short by a pause or a lost engine goes back
// to the front of the list; its finished positions are in the FEN cache, so it resumes cheaply.
async function runGame(item: AnalysisQueueItem, slot: number, batch: Batch): Promise<boolean> {
  const { deps, rows, counts } = batch;
  const row: Row = { gameId: item.game_id, label: gameLabel(item.opp_username, item.end_time), done: 0, total: 0 };
  rows.set(item.game_id, row);
  try {
    const fens = positionsOf(item);
    row.total = fens.length;
    const evals: Eval[] = [];
    for (const fen of fens) {
      if ((await deps.gate()) === 'yield') {
        batch.yielded = true;
        batch.pending.unshift(item);
        return false;
      }
      evals.push(await evalFen(fen, slot, deps));
      row.done += 1;
      deps.report({ current: snapshotRows(rows) });
    }
    await deps.api.post(`/analysis/${encodeURIComponent(item.game_id)}`, { evals });
    counts.deepDone += 1;
    counts.deepRemaining = Math.max(0, counts.deepRemaining - 1);
    deps.report({ deepDone: counts.deepDone, deepRemaining: counts.deepRemaining });
    return true;
  } catch (err) {
    if (engineGone(err)) {
      batch.pending.unshift(item);
      return false;
    }
    bad.set(item.game_id, failCount(item.game_id) + 1);
    return true;
  } finally {
    rows.delete(item.game_id);
    deps.report({ current: snapshotRows(rows) });
  }
}

// A cached position is never sent to an engine.
async function evalFen(fen: string, slot: number, deps: AnalysisDeps): Promise<Eval> {
  const hit = deps.cache.get(fen);
  if (hit) return hit;
  const ev = await deps.engineFor(slot).evaluate(fen, { nodes: deps.nodes() });
  deps.cache.set(fen, ev);
  deps.evaluated();
  return ev;
}

// Copies, so a published list does not change when a row moves on.
function snapshotRows(rows: Map<string, Row>): Row[] {
  return [...rows.values()].map((r) => ({ ...r }));
}
