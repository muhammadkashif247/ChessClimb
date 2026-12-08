import { describe, expect, it, vi } from 'vitest';
import type { Eval } from '@/lib/types/analysis';
import { evaluateAll, REVIEW_NODES, START_FEN } from './analyse';

const ev = (cp: number): Eval => ({ best_uci: 'e2e4', cp, mate: null, pv_uci: [] });

describe('evaluateAll', () => {
  it('evaluates every position in order and reports the growing list', async () => {
    const evaluate = vi.fn(async (fen: string) => ev(fen.length));
    const reports: number[] = [];
    const evals = await evaluateAll(['a', 'bb', 'ccc'], { evaluate }, {
      cancelled: () => false,
      onEval: (so) => reports.push(so.length),
    });
    expect(evals.map((e) => e.cp)).toEqual([1, 2, 3]);
    expect(reports).toEqual([1, 2, 3]);
    expect(evaluate).toHaveBeenCalledWith('a', { nodes: REVIEW_NODES });
  });

  it('stops when cancelled', async () => {
    let stop = false;
    const evaluate = vi.fn(async () => {
      stop = true;
      return ev(0);
    });
    const evals = await evaluateAll(['a', 'b', 'c'], { evaluate }, { cancelled: () => stop, onEval: () => {} });
    expect(evals).toHaveLength(1);
    expect(evaluate).toHaveBeenCalledTimes(1);
  });

  it('starts from the standard position', () => {
    expect(START_FEN).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  });
});
