// Pure rules for timed puzzle runs (spec 13 §3). The puzzle steps reuse lib/puzzle-solve.ts.
import { isUserTurn, playAutoMove, playUserMove, startSolve, type Solve } from './puzzle-solve';
import type { Puzzle } from './types';

export const RUSH_STRIKE_LIMIT = 3;
export const RUSH_MODES = [3, 5] as const;
export type RushMode = (typeof RUSH_MODES)[number];

export type RushMissed = { puzzleId: string; fen: string };

export type RushState = {
  phase: 'idle' | 'playing' | 'ended';
  mode: RushMode;
  // queue[0] is the puzzle being played; the rest are still to come.
  queue: Puzzle[];
  solve: Solve;
  solved: number;
  strikes: number;
  missed: RushMissed[];
  // Best score for this mode before the run started, so the end screen can say "New best!".
  best: number;
  endAt: number;
  now: number;
};

export type RushAction =
  | { type: 'start'; mode: RushMode; items: Puzzle[]; best: number; now: number }
  | { type: 'tick'; now: number }
  | { type: 'move'; uci: string }
  | { type: 'auto' };

// Before a run starts. The mode picker is shown instead of the board.
export const IDLE_RUSH: RushState = {
  phase: 'idle',
  mode: 3,
  queue: [],
  solve: { fen: '', next: 0, status: 'failed' },
  solved: 0,
  strikes: 0,
  missed: [],
  best: 0,
  endAt: 0,
  now: 0,
};

export function bestKey(mode: RushMode): string {
  return `cc:rush:best:${mode}`;
}

// Minimal storage shape, so tests can pass a Map-backed fake.
type Store = Pick<Storage, 'getItem' | 'setItem'>;

// window.localStorage in the browser, null on the server.
export function browserStore(): Store | null {
  return typeof window === 'undefined' ? null : window.localStorage;
}

export function readBest(store: Store | null, mode: RushMode): number {
  const value = Number(store?.getItem(bestKey(mode)) ?? 0);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

// Keeps the higher of the stored best and the new score.
export function saveBest(store: Store | null, mode: RushMode, score: number): void {
  if (!store || score <= readBest(store, mode)) return;
  store.setItem(bestKey(mode), String(score));
}

export function remainingMs(endAt: number, now: number): number {
  return Math.max(0, endAt - now);
}

// Judges one user move. "playing" keeps the puzzle going, "solved" and "wrong" end it.
export function judgeUserMove(
  p: Puzzle,
  s: Solve,
  uci: string,
): { result: 'playing' | 'solved' | 'wrong'; solve: Solve } {
  const next = playUserMove(p, s, uci);
  if (next.status === 'failed') return { result: 'wrong', solve: s };
  if (next.status === 'solved') return { result: 'solved', solve: next };
  return { result: 'playing', solve: next };
}

// Ends a puzzle: counts it, drops it from the queue, and ends the run on the last puzzle or the 3rd strike.
function finishPuzzle(state: RushState, outcome: 'solved' | 'missed'): RushState {
  const [current, ...rest] = state.queue;
  const missed =
    outcome === 'missed' && current ? [...state.missed, { puzzleId: current.id, fen: state.solve.fen }] : state.missed;
  const strikes = state.strikes + (outcome === 'missed' ? 1 : 0);
  const next: RushState = {
    ...state,
    queue: rest,
    solved: state.solved + (outcome === 'solved' ? 1 : 0),
    strikes,
    missed,
    solve: rest[0] ? startSolve(rest[0]) : state.solve,
  };
  const over = rest.length === 0 || strikes >= RUSH_STRIKE_LIMIT;
  return over ? { ...next, phase: 'ended' } : next;
}

export function rushReducer(state: RushState, action: RushAction): RushState {
  switch (action.type) {
    case 'start': {
      const [first] = action.items;
      return {
        phase: 'playing',
        mode: action.mode,
        queue: action.items,
        solve: first ? startSolve(first) : { fen: '', next: 0, status: 'failed' },
        solved: 0,
        strikes: 0,
        missed: [],
        best: action.best,
        endAt: action.now + action.mode * 60_000,
        now: action.now,
      };
    }
    case 'tick': {
      if (state.phase !== 'playing') return state;
      const phase = action.now >= state.endAt ? 'ended' : 'playing';
      return { ...state, now: action.now, phase };
    }
    case 'move': {
      const current = state.queue[0];
      if (state.phase !== 'playing' || !current) return state;
      const judged = judgeUserMove(current, state.solve, action.uci);
      if (judged.result === 'playing') return { ...state, solve: judged.solve };
      return finishPuzzle({ ...state, solve: judged.solve }, judged.result === 'solved' ? 'solved' : 'missed');
    }
    case 'auto': {
      const current = state.queue[0];
      if (state.phase !== 'playing' || !current || state.solve.status !== 'playing') return state;
      if (isUserTurn(current, state.solve)) return state;
      const next = playAutoMove(current, state.solve);
      if (next.status === 'playing') return { ...state, solve: next };
      return finishPuzzle({ ...state, solve: next }, next.status === 'solved' ? 'solved' : 'missed');
    }
  }
}
