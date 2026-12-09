import { describe, expect, it } from 'vitest';
import type { Puzzle } from './types';
import {
  acceptAlternative,
  playAutoMove,
  playUserMove,
  solutionSan,
  startSolve,
  userColor,
  isUserTurn,
  type Solve,
} from './puzzle-solve';

// Back-rank position: Ra8# and Re8# are both mate.
const BACK_RANK = '6k1/5ppp/8/8/8/8/8/R3R1K1 w - - 0 1';
// Lichess-style: black to move, black plays the setup move h8g8, then white mates with Ra8.
const lichess: Puzzle = {
  id: 'l1',
  source: 'lichess',
  fen: '7k/8/6K1/8/8/8/8/R7 b - - 0 1',
  moves: ['h8g8', 'a1a8'],
  has_setup: true, origin: null,
  rating: 1200,
  themes: ['mate'],
};
// Own puzzle: white to move, mate in three steps with a reply in the middle (Ra7, Kg8, Ra8#).
const OWN_LINE: Puzzle = {
  id: 'own-1-4',
  source: 'own',
  fen: '7k/8/6K1/8/8/8/8/R7 w - - 0 1',
  moves: ['a1a7', 'h8g8', 'a7a8'],
  has_setup: false, origin: null,
  rating: 1400,
  themes: ['hangingPiece'],
  game_url: 'https://www.chess.com/game/live/1',
};
const OWN_MATE: Puzzle = { ...OWN_LINE, id: 'own-2-1', fen: BACK_RANK, moves: ['a1a8'] };

function play(p: Puzzle, s: Solve, ...ucis: string[]): Solve {
  let state = s;
  for (const uci of ucis) state = playUserMove(p, state, uci);
  return state;
}

describe('puzzle solving', () => {
  it('lichess: the setup move plays automatically, then the user mates', () => {
    let s = startSolve(lichess);
    expect(isUserTurn(lichess, s)).toBe(false);
    s = playAutoMove(lichess, s);
    expect(isUserTurn(lichess, s)).toBe(true);
    expect(userColor(lichess)).toBe('white');
    s = playUserMove(lichess, s, 'a1a8');
    expect(s.status).toBe('solved');
  });

  it('own puzzle: the user starts, the reply is automatic, the final move ends it', () => {
    let s = startSolve(OWN_LINE);
    expect(isUserTurn(OWN_LINE, s)).toBe(true);
    expect(userColor(OWN_LINE)).toBe('white');
    s = playUserMove(OWN_LINE, s, 'a1a7');
    expect(s.status).toBe('playing');
    expect(isUserTurn(OWN_LINE, s)).toBe(false);
    s = playAutoMove(OWN_LINE, s);
    expect(isUserTurn(OWN_LINE, s)).toBe(true);
    s = playUserMove(OWN_LINE, s, 'a7a8');
    expect(s.status).toBe('solved');
  });

  it('accepts a different checkmating move on the final step', () => {
    const s = playUserMove(OWN_MATE, startSolve(OWN_MATE), 'e1e8');
    expect(s.status).toBe('solved');
  });

  it('rejects a non-mating move on the final step', () => {
    const s = playUserMove(OWN_MATE, startSolve(OWN_MATE), 'e1e2');
    expect(s.status).toBe('failed');
    expect(s.fen).toBe(BACK_RANK);
  });

  it('rejects an alternative move that is not the last step', () => {
    // The first step must match moves[0] exactly; a different rook move is not a mate there.
    const s = play(OWN_LINE, startSolve(OWN_LINE), 'a1a8');
    expect(s.status).toBe('failed');
  });

  it('a wrong move fails the puzzle and shows the solution in SAN', () => {
    expect(play(OWN_LINE, startSolve(OWN_LINE), 'a1a2').status).toBe('failed');
    expect(solutionSan(OWN_LINE)).toEqual(['Ra7', 'Kg8', 'Ra8#']);
    expect(solutionSan(lichess)).toEqual(['Ra8#']);
  });

  it('ignores user moves when it is not the user turn', () => {
    const s = startSolve(lichess);
    expect(playUserMove(lichess, s, 'a1a8')).toBe(s);
  });
});

describe('acceptAlternative', () => {
  it('counts an also-good move as solved and moves the position on', () => {
    const p: Puzzle = {
      id: 'x',
      source: 'lichess',
      fen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1',
      moves: ['a1a2'],
      has_setup: false,
      rating: 1200,
      themes: [],
      origin: null,
    };
    const after = acceptAlternative(startSolve(p), 'a1a7');
    expect(after.status).toBe('solved');
    expect(after.next).toBe(1);
    expect(after.fen).toBe('4k3/R7/8/8/8/8/8/4K3 b - - 1 1');
  });
});
