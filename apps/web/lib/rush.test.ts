import { describe, expect, it } from 'vitest';
import type { Puzzle } from './types';
import {
  bestKey,
  judgeUserMove,
  readBest,
  remainingMs,
  rushReducer,
  saveBest,
  type RushState,
} from './rush';
import { startSolve } from './puzzle-solve';

// Lichess-style: black to move; black plays the setup h8g8, then white mates with a1a8.
const MATE_IN_ONE: Puzzle = {
  id: 'l1',
  source: 'lichess',
  fen: '7k/8/6K1/8/8/8/8/R7 b - - 0 1',
  moves: ['h8g8', 'a1a8'],
  has_setup: true, origin: null,
  rating: 1200,
  themes: ['mate'],
};
// White to move, back-rank mate with Re8 or Ra8 (both accepted on the final step).
const BACK_RANK: Puzzle = {
  id: 'b1',
  source: 'lichess',
  fen: '6k1/5ppp/8/8/8/8/8/R3R1K1 w - - 0 1',
  moves: ['e1e8'],
  has_setup: false, origin: null,
  rating: 900,
  themes: ['backRankMate'],
};

function memoryStore() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

// The state after the setup move, so the user is to move on MATE_IN_ONE.
function userTurnState(items: Puzzle[]): RushState {
  const started = rushReducer(
    { phase: 'playing', mode: 3, queue: [], solve: startSolve(items[0]), solved: 0, strikes: 0, missed: [], best: 0, endAt: 0, now: 0 },
    { type: 'start', mode: 3, items, best: 2, now: 1000 },
  );
  return rushReducer(started, { type: 'auto' });
}

describe('judgeUserMove', () => {
  it('keeps the puzzle going on an expected move that is not the last', () => {
    const line: Puzzle = { ...BACK_RANK, moves: ['e1e7', 'g8h8', 'e7e8'] };
    const judged = judgeUserMove(line, startSolve(line), 'e1e7');
    expect(judged.result).toBe('playing');
    expect(judged.solve.next).toBe(1);
  });

  it('marks a wrong move as wrong and leaves the position', () => {
    const s = userTurnState([MATE_IN_ONE]).solve;
    const judged = judgeUserMove(MATE_IN_ONE, s, 'a1a7');
    expect(judged.result).toBe('wrong');
    expect(judged.solve).toBe(s);
  });

  it('accepts any checkmate on the final step', () => {
    const s = startSolve(BACK_RANK);
    expect(judgeUserMove(BACK_RANK, s, 'a1a7').result).toBe('wrong');
    expect(judgeUserMove(BACK_RANK, s, 'e1e8').result).toBe('solved');
    expect(judgeUserMove(BACK_RANK, s, 'a1a8').result).toBe('solved');
  });
});

describe('rushReducer', () => {
  it('plays the setup move, then a solved puzzle moves to the next one and counts it', () => {
    const state = userTurnState([MATE_IN_ONE, BACK_RANK]);
    const next = rushReducer(state, { type: 'move', uci: 'a1a8' });
    expect(next.solved).toBe(1);
    expect(next.queue[0]?.id).toBe('b1');
    expect(next.phase).toBe('playing');
  });

  it('counts a wrong move as a strike and records the position faced', () => {
    const state = userTurnState([MATE_IN_ONE, BACK_RANK]);
    const next = rushReducer(state, { type: 'move', uci: 'a1a7' });
    expect(next.strikes).toBe(1);
    expect(next.missed).toEqual([{ puzzleId: 'l1', fen: state.solve.fen }]);
    expect(next.queue[0]?.id).toBe('b1');
  });

  it('ends the run on the third strike', () => {
    // Each wrong move is followed by the next puzzle's setup move, as the component would do.
    const strike = (s: RushState) => rushReducer(rushReducer(s, { type: 'auto' }), { type: 'move', uci: 'a1a7' });
    let state = userTurnState([MATE_IN_ONE, MATE_IN_ONE, MATE_IN_ONE, MATE_IN_ONE]);
    state = strike(state);
    state = strike(state);
    expect(state.phase).toBe('playing');
    state = strike(state);
    expect(state.strikes).toBe(3);
    expect(state.phase).toBe('ended');
  });

  it('ends the run when the puzzles run out', () => {
    const state = rushReducer(userTurnState([MATE_IN_ONE]), { type: 'move', uci: 'a1a8' });
    expect(state.phase).toBe('ended');
    expect(state.solved).toBe(1);
  });

  it('ends the run when time is up, and keeps the puzzle in progress uncounted', () => {
    const state = rushReducer(userTurnState([MATE_IN_ONE]), { type: 'tick', now: 1000 + 3 * 60_000 });
    expect(state.phase).toBe('ended');
    expect(state.solved).toBe(0);
    expect(state.missed).toEqual([]);
  });

  it('sets the end time from the mode', () => {
    const state = rushReducer(userTurnState([MATE_IN_ONE]), { type: 'tick', now: 1000 });
    expect(state.endAt).toBe(1000 + 3 * 60_000);
  });
});

describe('remainingMs', () => {
  it('never goes below zero', () => {
    expect(remainingMs(1000, 400)).toBe(600);
    expect(remainingMs(1000, 2000)).toBe(0);
  });
});

describe('best score storage', () => {
  it('uses one key per mode', () => {
    expect(bestKey(3)).toBe('cc:rush:best:3');
    expect(bestKey(5)).toBe('cc:rush:best:5');
  });

  it('reads 0 when nothing is stored or the value is junk', () => {
    const store = memoryStore();
    expect(readBest(store, 3)).toBe(0);
    store.setItem('cc:rush:best:3', 'nope');
    expect(readBest(store, 3)).toBe(0);
    expect(readBest(null, 5)).toBe(0);
  });

  it('keeps only the higher score per mode', () => {
    const store = memoryStore();
    saveBest(store, 3, 4);
    saveBest(store, 3, 2);
    expect(readBest(store, 3)).toBe(4);
    expect(readBest(store, 5)).toBe(0);
    saveBest(store, 5, 1);
    expect(readBest(store, 5)).toBe(1);
  });
});
