import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ClientApiError, clientApi } from '@/lib/client-api';
import type { Eval } from '@/lib/types/analysis';
import { analyseGame, runReview } from './run-review';
import type { LiveGame, ReviewState } from './types';

vi.mock('@/lib/client-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/client-api')>()),
  clientApi: vi.fn(),
}));

const game: LiveGame = {
  id: 'g1',
  url: 'https://www.chess.com/game/live/1',
  color: 'white',
  result: 'win',
  end_time: '2026-01-01T00:00:00Z',
  white: { username: 'me', rating: 1100 },
  black: { username: 'them', rating: 1200 },
  moves_uci: ['e2e4', 'e7e5'],
  clocks: [],
};

// Every position gets the same flat eval; the test is about the flow, not the numbers.
const ev = { best_uci: 'e2e4', cp: 10, mate: null, pv_uci: ['e2e4'] } as Eval;

const engine = {
  evaluate: vi.fn(async (): Promise<Eval> => ({ best_uci: 'e2e4', cp: 10, mate: null, pv_uci: ['e2e4'] })),
};

function collect() {
  const states: ReviewState[] = [];
  return { states, report: (s: ReviewState) => states.push(s) };
}

beforeEach(() => {
  window.sessionStorage.clear();
  vi.clearAllMocks();
});

describe('runReview', () => {
  it('reports progress, fills the analysis and caches the finished review', async () => {
    vi.mocked(clientApi).mockResolvedValueOnce(game);
    const { states, report } = collect();

    await runReview('g1', { engine, report, cancelled: () => false });

    expect(clientApi).toHaveBeenCalledWith('/games/g1/moves');
    expect(engine.evaluate).toHaveBeenCalledTimes(3);
    const last = states.at(-1);
    expect(last?.status).toBe('review');
    if (last?.status !== 'review') throw new Error('expected a review');
    expect(last.analysis.complete).toBe(true);
    expect(last.analysis.sans).toEqual(['e4', 'e5']);
    expect(last.analysis.moves.map((m) => m.side)).toEqual(['white', 'black']);
    expect(window.sessionStorage.getItem('cc:review:g1')).not.toBeNull();
  });

  it('shows a finished review from the tab cache without calling the server', async () => {
    vi.mocked(clientApi).mockResolvedValueOnce(game);
    await runReview('g1', { engine, report: () => {}, cancelled: () => false });
    vi.clearAllMocks();

    const { states, report } = collect();
    await runReview('g1', { engine, report, cancelled: () => false });

    expect(clientApi).not.toHaveBeenCalled();
    expect(engine.evaluate).not.toHaveBeenCalled();
    expect(states).toHaveLength(1);
  });

  it('reports not_found for a game that is not in the account', async () => {
    vi.mocked(clientApi).mockRejectedValueOnce(new ClientApiError(404, 'not_found', 'nope'));
    const { states, report } = collect();
    await runReview('g1', { engine, report, cancelled: () => false });
    expect(states).toEqual([{ status: 'error', reason: 'not_found' }]);
  });

  it('reports unavailable with the chess.com link the 502 names, in one request', async () => {
    vi.mocked(clientApi).mockRejectedValueOnce(new ClientApiError(502, 'chesscom_unavailable', 'down', game.url));
    const { states, report } = collect();
    await runReview('g1', { engine, report, cancelled: () => false });
    expect(clientApi).toHaveBeenCalledTimes(1);
    expect(states).toEqual([{ status: 'error', reason: 'unavailable', url: game.url }]);
  });

  it('drops a 502 url that is not a chess.com game link', async () => {
    vi.mocked(clientApi).mockRejectedValueOnce(new ClientApiError(502, 'chesscom_unavailable', 'down', 'https://evil.example/x'));
    const { states, report } = collect();
    await runReview('g1', { engine, report, cancelled: () => false });
    expect(states).toEqual([{ status: 'error', reason: 'unavailable', url: undefined }]);
  });

  it('fetches afresh when the cached entry is not JSON', async () => {
    window.sessionStorage.setItem('cc:review:g1', '{not json');
    vi.mocked(clientApi).mockResolvedValueOnce(game);
    const { states, report } = collect();
    await runReview('g1', { engine, report, cancelled: () => false });
    expect(clientApi).toHaveBeenCalledWith('/games/g1/moves');
    expect(states.at(-1)).toMatchObject({ status: 'review', analysis: { complete: true } });
    expect(JSON.parse(window.sessionStorage.getItem('cc:review:g1') ?? 'null').evals).toHaveLength(3);
  });

  it('fetches afresh when the cached evals do not match the positions', async () => {
    window.sessionStorage.setItem('cc:review:g1', JSON.stringify({ game, evals: [ev, ev, ev, ev, ev] }));
    vi.mocked(clientApi).mockResolvedValueOnce(game);
    const { states, report } = collect();
    await runReview('g1', { engine, report, cancelled: () => false });
    expect(clientApi).toHaveBeenCalledTimes(1);
    expect(states.at(-1)).toMatchObject({ status: 'review', analysis: { complete: true } });
  });

  it('fetches afresh when the cached moves do not play out', async () => {
    const illegal = { ...game, moves_uci: ['e2e5'] };
    window.sessionStorage.setItem('cc:review:g1', JSON.stringify({ game: illegal, evals: [ev, ev] }));
    vi.mocked(clientApi).mockResolvedValueOnce(game);
    const { states, report } = collect();
    await runReview('g1', { engine, report, cancelled: () => false });
    expect(clientApi).toHaveBeenCalledWith('/games/g1/moves');
    expect(states.at(-1)).toMatchObject({ status: 'review', analysis: { complete: true, sans: ['e4', 'e5'] } });
  });

  it('reports an engine error when a position cannot be evaluated, and caches nothing', async () => {
    vi.mocked(clientApi).mockResolvedValueOnce(game);
    const failing = { evaluate: vi.fn().mockRejectedValue(new Error('engine failed to load')) };
    const { states, report } = collect();
    await runReview('g1', { engine: failing, report, cancelled: () => false });
    expect(states.at(-1)).toEqual({ status: 'error', reason: 'engine' });
    expect(window.sessionStorage.getItem('cc:review:g1')).toBeNull();
  });
});

describe('analyseGame', () => {
  const localKey = 'local:2026-01-01T00:00:00.000Z';

  it('analyses a game the caller already has, under its own cache key, without the server', async () => {
    const { states, report } = collect();
    await analyseGame({ ...game, id: 'local', url: '' }, localKey, { engine, report, cancelled: () => false });

    expect(clientApi).not.toHaveBeenCalled();
    expect(engine.evaluate).toHaveBeenCalledTimes(3);
    expect(states.at(-1)).toMatchObject({ status: 'review', analysis: { complete: true, sans: ['e4', 'e5'] } });
    expect(window.sessionStorage.getItem('cc:review:' + localKey)).not.toBeNull();
  });

  it('shows the cached review for the same key without evaluating', async () => {
    await analyseGame(game, localKey, { engine, report: () => {}, cancelled: () => false });
    vi.clearAllMocks();

    const { states, report } = collect();
    await analyseGame(game, localKey, { engine, report, cancelled: () => false });

    expect(engine.evaluate).not.toHaveBeenCalled();
    expect(states).toHaveLength(1);
  });
});
