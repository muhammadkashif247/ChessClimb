import { describe, expect, it } from 'vitest';
import type { Puzzle } from './types';
import { startSolve } from './puzzle-solve';
import { hintSteps, ideaText } from './puzzle-hints';

// Back-rank mate: Ra8# is the solution. White to move, so the user plays the first move.
const mate: Puzzle = {
  id: 'm1',
  source: 'lichess',
  fen: '6k1/5ppp/8/8/8/8/8/R3R1K1 w - - 0 1',
  moves: ['a1a8'],
  has_setup: false,
  rating: 1200,
  themes: ['backRankMate'],
};

describe('hintSteps', () => {
  it('gives the idea, the piece and square, and the SAN move', () => {
    expect(hintSteps(mate, startSolve(mate))).toEqual({
      idea: 'Idea: back-rank mate.',
      where: 'Move your rook on a1.',
      san: 'Ra8#',
      piece: 'rook',
      square: 'a1',
      themes: ['backRankMate'],
    });
  });

  it('returns null when it is the opponent move', () => {
    const setup: Puzzle = { ...mate, has_setup: true, fen: '6k1/5ppp/8/8/8/8/8/R3R1K1 b - - 0 1', moves: ['g8h8', 'a1a8'] };
    expect(hintSteps(setup, startSolve(setup))).toBeNull();
  });

  it('returns null once the puzzle is over', () => {
    expect(hintSteps(mate, { fen: mate.fen, next: 1, status: 'solved' })).toBeNull();
  });
});

describe('ideaText', () => {
  it('uses the picker label in lower case', () => {
    expect(ideaText(['fork'])).toBe('Idea: fork.');
  });

  it('falls back when no theme is known', () => {
    expect(ideaText([])).toBe('Idea: find the forcing move.');
    expect(ideaText(['advantage'])).toBe('Idea: find the forcing move.');
  });
});
