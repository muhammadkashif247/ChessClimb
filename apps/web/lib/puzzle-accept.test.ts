import { describe, expect, it, vi } from 'vitest';
import { ALSO_GOOD_CP, isAlsoGood, isAlsoGoodMove, moverScore, type AcceptEval } from './puzzle-accept';

// Evals are after the move, so the opponent is to move: cp and mate are from the opponent's view.
const cp = (v: number): AcceptEval => ({ cp: v, mate: null });
const mateIn = (m: number): AcceptEval => ({ cp: null, mate: m });
// moverScore is null only for an eval with no score, which these tests never build.
const score = (e: AcceptEval): number => moverScore(e) ?? Number.NaN;

describe('moverScore', () => {
  it('flips the opponent cp to the mover view', () => {
    expect(moverScore(cp(50))).toBe(-50);
    expect(moverScore(cp(-20))).toBe(20);
  });

  it('gives mate for the mover the top score', () => {
    expect(score(mateIn(0))).toBeGreaterThan(score(cp(100000)));
    expect(score(mateIn(-3))).toBeGreaterThan(score(cp(900)));
  });

  it('gives mated for the mover the bottom score', () => {
    expect(score(mateIn(2))).toBeLessThan(score(cp(-900)));
  });

  it('returns null with neither cp nor mate', () => {
    expect(moverScore({ cp: null, mate: null })).toBeNull();
  });
});

describe('isAlsoGood', () => {
  it('rejects a move that loses more than 30 cp', () => {
    // Mover +10 against the stored move's mover +80: loses 70.
    expect(isAlsoGood(cp(-10), cp(-80))).toBe(false);
  });

  it('accepts a move that loses exactly 30 cp', () => {
    expect(ALSO_GOOD_CP).toBe(30);
    // Mover 0 against the stored move's mover +30.
    expect(isAlsoGood(cp(0), cp(-30))).toBe(true);
  });

  it('rejects a move that loses 31 cp', () => {
    // Mover -1 against the stored move's mover +30.
    expect(isAlsoGood(cp(1), cp(-30))).toBe(false);
  });

  it('accepts a move that is better than the stored one', () => {
    expect(isAlsoGood(cp(-200), cp(100))).toBe(true);
  });

  it('rejects when the stored move mates for the mover and the user move does not', () => {
    // The stored move mates in 2 for the mover.
    expect(isAlsoGood(cp(-900), mateIn(-2))).toBe(false);
  });

  it('accepts when the user move mates and the stored one does not', () => {
    expect(isAlsoGood(mateIn(-3), cp(300))).toBe(true);
  });

  it('accepts when both lines mate for the mover', () => {
    expect(isAlsoGood(mateIn(-5), mateIn(-1))).toBe(true);
  });

  it('accepts a user move that is checkmate itself (mate 0 after the move)', () => {
    expect(isAlsoGood(mateIn(0), cp(500))).toBe(true);
  });

  it('rejects a user move that gets mated when the stored one does not', () => {
    expect(isAlsoGood(mateIn(2), cp(0))).toBe(false);
  });

  it('rejects when an eval has no score', () => {
    expect(isAlsoGood({ cp: null, mate: null }, cp(0))).toBe(false);
  });
});

describe('isAlsoGoodMove', () => {
  // Fake engine: the evaluation depends only on the position after the move.
  const start = '4k3/8/8/8/8/8/8/R3K3 w - - 0 1';

  it('returns false for the stored move itself, without evaluating', async () => {
    const evaluate = vi.fn();
    expect(await isAlsoGoodMove(start, 'a1a2', 'a1a2', evaluate)).toBe(false);
    expect(evaluate).not.toHaveBeenCalled();
  });

  it('returns false for an illegal move', async () => {
    const evaluate = vi.fn();
    expect(await isAlsoGoodMove(start, 'a1a2', 'a1h5', evaluate)).toBe(false);
    expect(evaluate).not.toHaveBeenCalled();
  });

  it('accepts when the fake engine rates the user move as good as the stored one', async () => {
    const evaluate = vi.fn(async () => cp(0));
    // Both positions evaluate equal (0 cp), so the user loses nothing.
    expect(await isAlsoGoodMove(start, 'a1a2', 'a1a7', evaluate)).toBe(true);
    expect(evaluate).toHaveBeenCalledTimes(2);
  });

  it('rejects when the user move loses more than 30 cp by the fake engine', async () => {
    // After Ra7 the opponent is +1.5 (the user is -1.5); after the stored Ra2 the user is +1.5.
    const evaluate = vi.fn(async (fen: string) => (fen.startsWith('4k3/R7') ? cp(150) : cp(-150)));
    expect(await isAlsoGoodMove(start, 'a1a2', 'a1a7', evaluate)).toBe(false);
  });

  it('lets an evaluator error reach the caller', async () => {
    const evaluate = vi.fn(async () => {
      throw new Error('engine failed to load');
    });
    await expect(isAlsoGoodMove(start, 'a1a2', 'a1a7', evaluate)).rejects.toThrow('engine failed to load');
  });
});
