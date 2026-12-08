import { describe, expect, it } from 'vitest';
import type { LiveGame, LiveMove } from './types';
import { boardAscii, explainFacts, ratingBand } from './facts';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('boardAscii', () => {
  it('prints rank 8 first with dots for empty squares', () => {
    const lines = boardAscii(START).split('\n');
    expect(lines).toHaveLength(8);
    expect(lines[0]).toBe('rnbqkbnr');
    expect(lines[3]).toBe('........');
    expect(lines[7]).toBe('RNBQKBNR');
  });
});

describe('ratingBand', () => {
  it('uses 200-point bands from 400 and 2000+ at the top', () => {
    expect(ratingBand(1000)).toBe('1000-1200');
    expect(ratingBand(1199)).toBe('1000-1200');
    expect(ratingBand(300)).toBe('400-600');
    expect(ratingBand(null)).toBe('400-600');
    expect(ratingBand(2500)).toBe('2000+');
  });
});

describe('explainFacts', () => {
  const game = {
    id: 'g1',
    url: '',
    color: 'white',
    result: 'loss',
    end_time: '2026-01-01T00:00:00Z',
    white: { username: 'me', rating: 1100 },
    black: { username: 'them', rating: 1500 },
    moves_uci: ['e2e4'],
    clocks: [],
  } as LiveGame;
  const move: LiveMove = {
    ply: 0,
    side: 'black',
    played_san: 'e5',
    best_san: 'c5',
    pv_san: ['c5', 'Nf3'],
    cp_before: -20,
    mate_before: null,
    cp_after: -250,
    mate_after: null,
    win_before: 47,
    win_after: 10,
    label: 'blunder',
    accuracy: 30,
  };

  it('uses the mover band and the mover view of the evals', () => {
    const facts = explainFacts(game, move, START);
    expect(facts.player_band).toBe('1400-1600');
    expect(facts.eval_before).toBe('-0.2');
    expect(facts.eval_after).toBe('-2.5');
    expect(facts.move_number).toBe(1);
    expect(facts).not.toHaveProperty('tags');
  });
});
