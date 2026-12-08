import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Eval } from '@/lib/types/analysis';
import { applyUci } from '@/lib/chess';
import { coachFacts, drillMoveOk, pvToSan, quizMoveSound, scenarioFinal } from './train-engine';

const { engine } = vi.hoisted(() => ({ engine: { evaluate: vi.fn(), play: vi.fn() } }));
vi.mock('@/lib/engine/engine', () => ({ getEngine: () => engine }));

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const AFTER_E4 = applyUci(START, 'e2e4')!;

const ev = (cp: number | null, mate: number | null = null, pv: string[] = []): Eval => ({
  best_uci: 'e2e4',
  cp,
  mate,
  pv_uci: pv,
});

// Evals keyed by FEN, so each test states exactly what the engine "sees" in each position.
let evals: Map<string, Eval>;
beforeEach(() => {
  evals = new Map();
  engine.evaluate.mockReset();
  engine.evaluate.mockImplementation(async (fen: string) => {
    const found = evals.get(fen);
    if (!found) throw new Error(`no fake eval for ${fen}`);
    return found;
  });
});

describe('drillMoveOk', () => {
  it('is true when the move loses less than 10 win%', async () => {
    evals.set(START, ev(50)); // mover is slightly better
    evals.set(AFTER_E4, ev(-50)); // opponent is slightly worse: nothing lost
    expect(await drillMoveOk(START, 'e2e4')).toBe(true);
  });

  it('is false when the opponent is clearly winning after the move', async () => {
    evals.set(START, ev(50));
    evals.set(AFTER_E4, ev(500)); // opponent (to move) is +5: the mover lost about 40 win%
    expect(await drillMoveOk(START, 'e2e4')).toBe(false);
  });
});

describe('quizMoveSound', () => {
  it('accepts a move within 5 win% of the best', async () => {
    evals.set(START, ev(50));
    evals.set(AFTER_E4, ev(-50));
    expect(await quizMoveSound(START, 'e2e4')).toBe(true);
  });

  it('rejects a move that drops the win chance a lot', async () => {
    evals.set(START, ev(50));
    evals.set(AFTER_E4, ev(300));
    expect(await quizMoveSound(START, 'e2e4')).toBe(false);
  });
});

describe('pvToSan', () => {
  it('turns a UCI line into SAN and stops at the first illegal move', () => {
    expect(pvToSan(START, ['e2e4', 'e7e5', 'g1f3', 'e1e8'])).toEqual(['e4', 'e5', 'Nf3']);
  });
});

describe('coachFacts', () => {
  it('gives the best move, the eval for the side to move and the line in SAN', async () => {
    evals.set(START, ev(30, null, ['e2e4', 'e7e5']));
    expect(await coachFacts(START)).toEqual({ best_san: 'e4', eval: '+0.3', pv_san: ['e4', 'e5'] });
  });
});

describe('scenarioFinal', () => {
  it('converts the eval to the user view when the opponent is to move', async () => {
    // Black to move after the user's move: the engine's +1.00 is for black, so the user sees -1.00.
    evals.set(AFTER_E4, ev(100));
    expect(await scenarioFinal(AFTER_E4, 'white')).toEqual({ final_cp: -100, final_mate: null });
  });

  it('reports a checkmate as +1 when the user mated and -1 when the user is mated', async () => {
    const opponentMated = 'k7/8/8/8/8/8/8/K6R b - - 0 1'; // black to move, mate 0: black is mated
    evals.set(opponentMated, ev(null, 0));
    expect(await scenarioFinal(opponentMated, 'white')).toEqual({ final_cp: null, final_mate: 1 });

    const userMated = 'k7/8/8/8/8/8/8/K6R w - - 0 1'; // white to move, mate 0: the user is mated
    evals.set(userMated, ev(null, 0));
    expect(await scenarioFinal(userMated, 'white')).toEqual({ final_cp: null, final_mate: -1 });
  });
});
