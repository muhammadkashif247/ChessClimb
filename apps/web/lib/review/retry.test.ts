import { describe, expect, it } from 'vitest';
import type { Eval } from '@/lib/types/analysis';
import { gradeRetry, retryTargets, type RetryEngine } from './retry';
import type { LiveMove } from './types';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function move(over: Partial<LiveMove>): LiveMove {
  return {
    ply: 0,
    side: 'white',
    played_san: 'f3',
    best_san: 'e4',
    pv_san: ['e4'],
    cp_before: 0,
    mate_before: null,
    cp_after: -300,
    mate_after: null,
    win_before: 50,
    win_after: 20,
    label: 'blunder',
    accuracy: 40,
    ...over,
  };
}

// A fake engine that always answers with the same eval and records what it was asked.
function fakeEngine(ev: Eval): RetryEngine & { calls: { fen: string; nodes: number }[] } {
  const calls: { fen: string; nodes: number }[] = [];
  return {
    calls,
    async evaluate(fen, opts) {
      calls.push({ fen, nodes: opts.nodes });
      return ev;
    },
  };
}

describe('retryTargets', () => {
  it('keeps only the side’s mistakes and blunders, in ply order', () => {
    const moves = [
      move({ ply: 4, label: 'blunder' }),
      move({ ply: 0, label: 'mistake' }),
      move({ ply: 2, label: 'good' }),
      move({ ply: 6, label: 'mistake', side: 'black' }),
      move({ ply: 8, label: 'inaccuracy' }),
    ];
    expect(retryTargets(moves, 'white').map((m) => m.ply)).toEqual([0, 4]);
  });
});

describe('gradeRetry', () => {
  it('accepts the engine best move without asking the engine', async () => {
    const engine = fakeEngine({ best_uci: '', cp: 0, mate: null, pv_uci: [] });
    const ok = await gradeRetry({ move: move({}), fen: START, bestUci: 'e2e4', uci: 'e2e4' }, engine);
    expect(ok).toBe(true);
    expect(engine.calls).toHaveLength(0);
  });

  it('accepts a different move that keeps the win chance within 5 points', async () => {
    // Opponent is at +40 (about 54%), so the user is at about 46%: within 5 of 50.
    const engine = fakeEngine({ best_uci: '', cp: 40, mate: null, pv_uci: [] });
    const m = move({ win_before: 50 });
    const ok = await gradeRetry({ move: m, fen: START, bestUci: 'e2e4', uci: 'g1f3' }, engine);
    expect(ok).toBe(true);
    expect(engine.calls[0].nodes).toBe(80_000);
  });

  it('accepts a non-best move that is clearly better than win_before', async () => {
    // The opponent is at -200 (about 25%), so the user is at about 75%: above win_before 50.
    const engine = fakeEngine({ best_uci: '', cp: -200, mate: null, pv_uci: [] });
    const ok = await gradeRetry({ move: move({ win_before: 50 }), fen: START, bestUci: 'e2e4', uci: 'g1f3' }, engine);
    expect(ok).toBe(true);
  });

  it('rejects a move that loses more than 5 points', async () => {
    // The opponent is at +300 (about 75%), so the user is at about 25%: far from 50.
    const engine = fakeEngine({ best_uci: '', cp: 300, mate: null, pv_uci: [] });
    const ok = await gradeRetry({ move: move({ win_before: 50 }), fen: START, bestUci: 'e2e4', uci: 'f2f3' }, engine);
    expect(ok).toBe(false);
  });

  it('scores the user’s view, not the opponent’s', async () => {
    // The opponent is at +300 (about 75%), so the user is at about 25%. With win_before 25 that is
    // correct; read as the opponent's view it would be 75 and wrong.
    const engine = fakeEngine({ best_uci: '', cp: 300, mate: null, pv_uci: [] });
    const ok = await gradeRetry({ move: move({ win_before: 25 }), fen: START, bestUci: 'e2e4', uci: 'f2f3' }, engine);
    expect(ok).toBe(true);
  });

  it('accepts a move that mates, whatever the win chance was', async () => {
    const engine = fakeEngine({ best_uci: '', cp: null, mate: 0, pv_uci: [] });
    const ok = await gradeRetry({ move: move({ win_before: 60 }), fen: START, bestUci: 'e2e4', uci: 'f2f3' }, engine);
    expect(ok).toBe(true);
  });

  it('rejects an illegal attempt without asking the engine', async () => {
    const engine = fakeEngine({ best_uci: '', cp: 0, mate: null, pv_uci: [] });
    const ok = await gradeRetry({ move: move({}), fen: START, bestUci: 'e2e4', uci: 'e2e5' }, engine);
    expect(ok).toBe(false);
    expect(engine.calls).toHaveLength(0);
  });
});
