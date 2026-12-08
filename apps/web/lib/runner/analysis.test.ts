import { describe, expect, it, vi } from 'vitest';
import type { AnalysisQueue, AnalysisQueueItem, Eval } from '@/lib/types';
import { applyUci } from '@/lib/chess';
import { beginReview } from '@/lib/review/active';
import { BACKOFF_MS, drainAnalysis, positionsOf, type AnalysisApi, type AnalysisDeps } from './analysis';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const ev: Eval = { best_uci: 'e2e4', cp: 30, mate: null, pv_uci: ['e2e4'] };

const item = (over: Partial<AnalysisQueueItem> = {}): AnalysisQueueItem => ({
  game_id: 'g1',
  start_fen: START,
  moves_uci: ['e2e4', 'e7e5'],
  ply_count: 2,
  nodes: 150000,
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

function deps(api: AnalysisApi) {
  const evaluated: { fen: string; nodes: number }[] = [];
  const report = vi.fn();
  const sleep = vi.fn(async () => undefined);
  const engine = {
    evaluate: vi.fn(async (fen: string, opts: { nodes: number }) => {
      evaluated.push({ fen, nodes: opts.nodes });
      return ev;
    }),
  };
  const d: AnalysisDeps = { api, engine, sleep, waitVisible: async () => undefined, report };
  return { d, evaluated, report, sleep, engine };
}

describe('drainAnalysis', () => {
  it('evaluates ply_count + 1 positions and posts them for each queued game', async () => {
    const { api, posts } = fakeApi([queue([item()]), queue([])]);
    const { d, evaluated, report } = deps(api);

    await drainAnalysis(d);

    const after1 = applyUci(START, 'e2e4');
    const after2 = applyUci(after1 as string, 'e7e5');
    expect(evaluated.map((e) => e.fen)).toEqual([START, after1, after2]);
    expect(evaluated.every((e) => e.nodes === 150000)).toBe(true);
    expect(posts).toHaveLength(1);
    expect(posts[0].path).toBe('/analysis/g1');
    expect(posts[0].body.evals).toHaveLength(3);
    expect(report).toHaveBeenCalledWith({ deepDone: 1, deepRemaining: 0 });
  });

  it('stops when the queue is empty without evaluating anything', async () => {
    const { api, posts, gets } = fakeApi([queue([])]);
    const { d, engine, sleep } = deps(api);

    await drainAnalysis(d);

    expect(engine.evaluate).not.toHaveBeenCalled();
    expect(posts).toHaveLength(0);
    expect(gets).toEqual(['/sync/status', '/analysis/queue?n=3']);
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
});

describe('drainAnalysis with a game that always fails', () => {
  // A bare-kings position: the engine below throws for it, and nothing else.
  const BAD_FEN = '8/8/8/8/8/8/8/K6k w - - 0 1';

  it('still posts the other games and tries the bad one at most twice', async () => {
    const bad = item({ game_id: 'gbad', start_fen: BAD_FEN, moves_uci: [], ply_count: 0 });
    const { api, posts, gets } = fakeApi([queue([bad, item()]), queue([bad]), queue([bad])]);
    const { d } = deps(api);
    const engineCalls: string[] = [];
    d.engine = {
      evaluate: vi.fn(async (fen: string) => {
        engineCalls.push(fen);
        if (fen === BAD_FEN) throw new Error('engine crashed');
        return ev;
      }),
    };

    await drainAnalysis(d);

    expect(posts.map((p) => p.path)).toEqual(['/analysis/g1']);
    expect(engineCalls.filter((fen) => fen === BAD_FEN)).toHaveLength(2);
    expect(gets.filter((p) => p.startsWith('/analysis/queue'))).toEqual([
      '/analysis/queue?n=3',
      '/analysis/queue?n=3',
      '/analysis/queue?n=4',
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

describe('drainAnalysis while a live review runs', () => {
  it('evaluates and posts nothing until the review ends, then resumes', async () => {
    const { api, posts } = fakeApi([queue([item()]), queue([item()]), queue([])]);
    const { d, engine } = deps(api);

    const endReview = beginReview();
    await drainAnalysis(d);
    expect(engine.evaluate).not.toHaveBeenCalled();
    expect(posts).toHaveLength(0);

    endReview();
    await drainAnalysis(d);
    expect(posts.map((p) => p.path)).toEqual(['/analysis/g1']);
  });

  it('stops a game between positions when a review starts, and posts nothing for it', async () => {
    const { api, posts } = fakeApi([queue([item()]), queue([])]);
    const { d, engine } = deps(api);
    let endReview = () => {};
    vi.mocked(engine.evaluate).mockImplementationOnce(async () => {
      endReview = beginReview();
      return ev;
    });

    await drainAnalysis(d);
    expect(engine.evaluate).toHaveBeenCalledTimes(1);
    expect(posts).toHaveLength(0);
    endReview();
  });
});
