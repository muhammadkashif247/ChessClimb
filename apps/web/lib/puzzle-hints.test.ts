import { describe, expect, it } from 'vitest';
import type { Puzzle, PuzzleOrigin } from './types';
import { startSolve } from './puzzle-solve';
import { hintSteps, IDEA, ideaFromSolution } from './puzzle-hints';

// Back-rank mate: Ra8# is the solution. White to move, so the user plays the first move.
const mate: Puzzle = {
  id: 'm1',
  source: 'lichess',
  fen: '6k1/5ppp/8/8/8/8/8/R3R1K1 w - - 0 1',
  moves: ['a1a8'],
  has_setup: false,
  rating: 1200,
  themes: ['backRankMate'],
  origin: null,
};

const origin = (kind: 'win' | 'save'): PuzzleOrigin => ({
  game_id: 'g1',
  opp_username: 'opp',
  end_time: '2026-12-09T12:00:00Z',
  color: 'white',
  move_no: 12,
  played_san: 'Ra2',
  best_san: 'Rd1',
  cp_before: 0,
  cp_after: -300,
  mate_before: null,
  mate_after: null,
  kind,
  tags: [],
});

// Quiet rook move: no check, no capture. Rook a1 to a2 with the king on e1 and the black king on e8.
const QUIET_FEN = '4k3/8/8/8/8/8/8/R3K3 w - - 0 1';
const quiet: Puzzle = { ...mate, id: 'q1', fen: QUIET_FEN, moves: ['a1a2'], themes: [] };

describe('ideaFromSolution', () => {
  it('says checkmate when the line mates', () => {
    expect(ideaFromSolution(mate.fen, mate.moves)).toBe(IDEA.mate);
  });

  it('says look for a check', () => {
    // Rook a1 to a5 checks the king on h5 along the fifth rank, and it is not mate.
    expect(ideaFromSolution('8/8/8/7k/8/8/8/R5K1 w - - 0 1', ['a1a5'])).toBe('Look for a check.');
  });

  it('says something can be taken', () => {
    expect(ideaFromSolution('4k3/8/8/8/8/8/3p4/3RK3 w - - 0 1', ['d1d2'])).toBe('Something can be taken.');
  });

  it('says find the safest move for a save puzzle', () => {
    expect(ideaFromSolution(QUIET_FEN, ['a1a2'], 'save')).toBe('Find the safest move.');
  });

  it('falls back to the position change for other quiet moves', () => {
    expect(ideaFromSolution(QUIET_FEN, ['a1a2'], 'win')).toBe('Look for the move that changes the position most.');
    expect(ideaFromSolution(QUIET_FEN, ['a1a2'])).toBe('Look for the move that changes the position most.');
  });
});

describe('hintSteps', () => {
  it('gives the idea from the solution, the piece and square, and the SAN move', () => {
    expect(hintSteps(mate, startSolve(mate))).toEqual({
      idea: 'There is a checkmate.',
      where: 'Move your rook on a1.',
      san: 'Ra8#',
      piece: 'rook',
      square: 'a1',
      themes: ['backRankMate'],
    });
  });

  it('uses the save idea for an own save puzzle', () => {
    expect(hintSteps({ ...quiet, origin: origin('save') }, startSolve(quiet))?.idea).toBe('Find the safest move.');
  });

  it('returns null when it is the opponent move', () => {
    const setup: Puzzle = { ...mate, has_setup: true, fen: '6k1/5ppp/8/8/8/8/8/R3R1K1 b - - 0 1', moves: ['g8h8', 'a1a8'] };
    expect(hintSteps(setup, startSolve(setup))).toBeNull();
  });

  it('returns null once the puzzle is over', () => {
    expect(hintSteps(mate, { fen: mate.fen, next: 1, status: 'solved' })).toBeNull();
  });
});
