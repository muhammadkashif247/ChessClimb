import { describe, expect, it, vi } from 'vitest';
import type { AnalysisQueue, AnalysisQueueItem, Eval } from '@/lib/types';
import { applyUci } from '@/lib/chess';
import { beginReview, reviewActive } from '@/lib/review/active';
import { BACKOFF_MS, drainAnalysis, positionsOf, type AnalysisApi, type AnalysisDeps } from './analysis';
import { createFenCache } from './fen-cache';
import { createGate } from './gate';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const ev: Eval = { best_uci: 'e2e4', cp: 30, mate: null, pv_uci: ['e2e4'] };
const NODES = 150_000;

const item = (over: Partial<AnalysisQueueItem> = {}): AnalysisQueueItem => ({
  game_id: 'g1',
  start_fen: START,
  moves_uci: ['e2e4', 'e7e5'],
  ply_count: 2,
  nodes: 1000,
  opp_username: 'hikaru',
  end_time: '2025-12-03T12:00:00Z',
  ...over,
});

const queue = (items: AnalysisQueueItem[], deep_remaining = items.length): AnalysisQueue => ({
  items,
  deep_remaining,
});

const status = { sync_state: { status: 'done', months_done: 1, months_total: 1, games_total: 2 }, analysis: { done: 0, total: 100 } };

// Serves /sync/status, then the queue responses in order. An Error entry is thrown.
function fakeApi(queues: (AnalysisQueue | Error)[]) {
  const gets: string[] = [];
  const posts: { path: string; body: { evals: Eval[] } }[] = [];
  let next = 0;
  const api: AnalysisApi = {
    get: async <T>(path: string) => {
      gets.push(path);
      if (path === '/sync/status') return status as T;
      const res = queues[Math.min(next++, queues.length - 1)];
      if (res instanceof Error) throw res;
      return res as T;
    },
    post: async (path, body) => {
      posts.push({ path, body: body as { evals: Eval[] } });
      return { status: 'done', refreshed: false };
    },
  };
  return { api, gets, posts };
}

// Two fake engines by slot. Each records the FENs it was asked for.
function fakeEngines(count = 1) {
  const calls: { slot: number; fen: string; nodes: number }[] = [];
  const engines = Array.from({ length: count }, (_, slot) => ({
    evaluate: vi.fn(async (fen: string, opts: { nodes: number }) => {
      calls.push({ slot, fen, nodes: opts.nodes });
      return ev;
    }),
  }));
  return { engines, calls };
}

function deps(api: AnalysisApi, over: Partial<AnalysisDeps> = {}) {
  const { engines, calls } = fakeEngines(over.maxWorkers ? over.maxWorkers() : 1);
  const report = vi.fn();
  const sleep = vi.fn(async () => undefined);
  const d: AnalysisDeps = {
    api,
    engineFor: (slot) => engines[slot],
    workers: () => 1,
    maxWorkers: () => 1,
    nodes: () => NODES,
    cache: createFenCache(),
    gate: async () => 'go',
    sleep,
    report,
    evaluated: () => undefined,
    ...over,
  };
  return { d, calls, report, sleep, engines };
}

describe('drainAnalysis', () => {
  it('evaluates ply_count + 1 positions with the plan nodes and posts the game', async () => {
    const { api, posts, gets } = fakeApi([queue([item()]), queue([])]);
    const { d, calls, report } = deps(api);

    await drainAnalysis(d);

    const after1 = applyUci(START, 'e2e4') as string;
    const after2 = applyUci(after1, 'e7e5') as string;
    expect(calls.map((c) => c.fen)).toEqual([START, after1, after2]);
    expect(calls.every((c) => c.nodes === NODES)).toBe(true);
    expect(posts).toHaveLength(1);
    expect(posts[0].path).toBe('/analysis/g1');
    expect(posts[0].body.evals).toHaveLength(3);
    expect(report).toHaveBeenCalledWith({ deepDone: 1, deepRemaining: 0 });
    expect(gets[0]).toBe('/sync/status');
  });

  it('asks for two games per engine slot, up to maxWorkers, so slots added mid-batch have games', async () => {
    const { api, gets } = fakeApi([queue([])]);
    const { d } = deps(api, { workers: () => 1, maxWorkers: () => 3 });

    await drainAnalysis(d);

    expect(gets).toContain('/analysis/queue?n=6');
  });

  it('stops when the queue is empty without evaluating anything', async () => {
    const { api, posts, gets } = fakeApi([queue([])]);
    const { d, calls, sleep } = deps(api);

    await drainAnalysis(d);

    expect(calls).toHaveLength(0);
    expect(posts).toHaveLength(0);
    expect(gets).toEqual(['/sync/status', '/analysis/queue?n=2']);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('backs off 30 s on an error, then carries on', async () => {
    const { api, posts } = fakeApi([new Error('502'), queue([item()]), queue([])]);
    const { d, sleep } = deps(api);

    await drainAnalysis(d);

    expect(sleep).toHaveBeenCalledWith(BACKOFF_MS);
    expect(BACKOFF_MS).toBe(30_000);
    expect(posts).toHaveLength(1);
  });

  it('a cached position never reaches an engine', async () => {
    const { api, posts } = fakeApi([queue([item({ game_id: 'a' }), item({ game_id: 'b' })]), queue([])]);
    const { d, calls } = deps(api);

    await drainAnalysis(d);

    // The second game repeats the first one's three positions, so it costs no engine calls.
    expect(calls).toHaveLength(3);
    expect(posts.map((p) => p.path)).toEqual(['/analysis/a', '/analysis/b']);
  });
});

describe('drainAnalysis with two engines', () => {
  it('posts each game once, and uses both engines', async () => {
    const games = [item({ game_id: 'p1' }), item({ game_id: 'p2', moves_uci: ['d2d4', 'd7d5'] })];
    const { api, posts } = fakeApi([queue(games), queue([])]);
    const { d, calls } = deps(api, { workers: () => 2, maxWorkers: () => 2 });

    await drainAnalysis(d);

    expect(posts.map((p) => p.path).sort()).toEqual(['/analysis/p1', '/analysis/p2']);
    expect(new Set(calls.map((c) => c.slot))).toEqual(new Set([0, 1]));
  });
});

describe('drainAnalysis with a game that always fails', () => {
  // A bare-kings position: the engine below throws for it, and nothing else.
  const BAD_FEN = '8/8/8/8/8/8/8/K6k w - - 0 1';

  it('still posts the other games and tries the bad one at most twice', async () => {
    const bad = item({ game_id: 'gbad', start_fen: BAD_FEN, moves_uci: [], ply_count: 0 });
    const { api, posts, gets } = fakeApi([queue([bad, item({ game_id: 'gok' })]), queue([bad]), queue([bad])]);
    const { d, engines } = deps(api);
    const engineCalls: string[] = [];
    engines[0] = {
      evaluate: vi.fn(async (fen: string) => {
        engineCalls.push(fen);
        if (fen === BAD_FEN) throw new Error('engine crashed');
        return ev;
      }),
    };
    d.engineFor = (slot) => engines[slot];

    await drainAnalysis(d);

    expect(posts.map((p) => p.path)).toEqual(['/analysis/gok']);
    expect(engineCalls.filter((fen) => fen === BAD_FEN)).toHaveLength(2);
    expect(gets.filter((p) => p.startsWith('/analysis/queue'))).toEqual([
      '/analysis/queue?n=2',
      '/analysis/queue?n=2',
      '/analysis/queue?n=3',
    ]);
  });
});

describe('positionsOf', () => {
  it('gives the start and one FEN per move', () => {
    expect(positionsOf(item())).toHaveLength(3);
  });

  it('throws on an illegal move so the game is retried, not posted', () => {
    expect(() => positionsOf(item({ moves_uci: ['e2e5'] }))).toThrow(/illegal move/);
  });
});

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('user pause', () => {
  it('returns at the next position, keeping the game; a new drain carries on after resume', async () => {
    const u1 = item({ game_id: 'u1' });
    const u2 = item({ game_id: 'u2', moves_uci: ['d2d4'] });
    const { api, posts } = fakeApi([queue([u1, u2]), queue([u2]), queue([])]);
    const { d, engines } = deps(api);
    // Pause on the third position of u1: the drain yields before u2's first position.
    let paused = false;
    let calls = 0;
    d.engineFor = () => ({
      evaluate: async (fen: string, opts: { nodes: number }) => {
        calls += 1;
        if (calls === 3) paused = true;
        return engines[0].evaluate(fen, opts);
      },
    });
    d.gate = async () => (paused ? 'yield' : 'go');

    await drainAnalysis(d);
    await flush();
    expect(posts.map((p) => p.path)).toEqual(['/analysis/u1']);
    expect(calls).toBe(3);

    paused = false;
    await drainAnalysis(d);
    expect(posts.map((p) => p.path)).toEqual(['/analysis/u1', '/analysis/u2']);
  });
});

describe('engine lost mid-game', () => {
  it('a terminated engine is not a failure: the game is retried from the front and posted', async () => {
    const g = item();
    const { api, posts } = fakeApi([queue([g]), queue([g]), queue([g]), queue([])]);
    const { d, engines } = deps(api);
    let lost = 0;
    d.engineFor = () => ({
      evaluate: async (fen: string, opts: { nodes: number }) => {
        // Two engine losses (two pool shrinks) before the engine works again.
        if (lost < 2) {
          lost += 1;
          throw new Error('engine terminated');
        }
        return engines[0].evaluate(fen, opts);
      },
    });

    await drainAnalysis(d);

    expect(lost).toBe(2);
    expect(posts.map((p) => p.path)).toEqual(['/analysis/g1']);
  });
});

describe('review gate', () => {
  it('waits while a live review is open, then carries on', async () => {
    const { api, posts } = fakeApi([queue([item()]), queue([])]);
    const reasons: unknown[] = [];
    const gate = createGate({
      isUserPaused: () => false,
      reviewActive,
      hidden: () => false,
      onReason: (r) => reasons.push(r),
      pollMs: 10,
    });
    const { d } = deps(api);
    d.gate = () => gate.wait();

    const endReview = beginReview();
    const drain = drainAnalysis(d);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(posts).toHaveLength(0);
    expect(reasons).toContain('review');

    endReview();
    await drain;
    expect(posts.map((p) => p.path)).toEqual(['/analysis/g1']);
  });
});
