import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { describeOutcome, outcomeOf, replay, sanList, scoreFor, takebackMoves, userMoveCount } from './game';

const START = new Chess().fen();

describe('outcomeOf', () => {
  it('is null while the game goes on', () => {
    expect(outcomeOf(START, ['e2e4', 'e7e5'])).toBeNull();
  });

  it('gives the win to the side that mates (Fool\'s mate)', () => {
    expect(outcomeOf(START, ['f2f3', 'e7e5', 'g2g4', 'd8h4'])).toEqual({ result: '0-1', reason: 'checkmate' });
  });

  it('calls stalemate a draw', () => {
    expect(outcomeOf('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', [])).toEqual({ result: '1/2-1/2', reason: 'stalemate' });
  });

  it('calls bare kings a draw by insufficient material', () => {
    expect(outcomeOf('8/8/8/4k3/8/8/8/4K3 w - - 0 1', [])).toEqual({ result: '1/2-1/2', reason: 'insufficient' });
  });

  it('calls the third repetition a draw, using the move history', () => {
    const shuffle = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
    expect(outcomeOf(START, [...shuffle, ...shuffle])).toEqual({ result: '1/2-1/2', reason: 'threefold' });
    expect(outcomeOf(START, shuffle)).toBeNull();
  });

  it('is not a dead position with two bishops on opposite colours', () => {
    expect(outcomeOf('8/8/8/3k4/8/2K5/8/B2B4 w - - 0 1', [])).toBeNull();
  });

  it('is a dead position with bishops all on one colour', () => {
    expect(outcomeOf('8/8/8/3k4/8/2K5/8/B1B5 w - - 0 1', [])).toEqual({ result: '1/2-1/2', reason: 'insufficient' });
  });

  it('calls 100 half-moves without a capture or pawn move a draw', () => {
    expect(outcomeOf('8/8/8/4k3/8/8/8/R3K3 w - - 100 80', [])).toEqual({ result: '1/2-1/2', reason: 'fifty-move' });
  });

  it('ends the game as a draw once the user has made the move limit', () => {
    const limit = { userColor: 'white' as const, max: 1 };
    expect(outcomeOf(START, ['e2e4'], limit)).toEqual({ result: '1/2-1/2', reason: 'move-limit' });
    expect(outcomeOf(START, ['e2e4', 'e7e5', 'g1f3', 'b8c6'], { userColor: 'white', max: 2 })).toEqual({
      result: '1/2-1/2',
      reason: 'move-limit',
    });
    expect(outcomeOf(START, ['e7e5', 'e2e4'], limit)).toBeNull();
    expect(outcomeOf(START, ['e2e4', 'e7e5'], { userColor: 'white', max: 2 })).toBeNull();
  });
});

describe('replay', () => {
  it('returns null for a move that does not play', () => {
    expect(replay(START, ['e2e5'])).toBeNull();
    expect(replay(START, ['zz'])).toBeNull();
  });
});

describe('userMoveCount', () => {
  it('counts the plies the user made, from either colour', () => {
    expect(userMoveCount(START, ['e2e4', 'e7e5', 'g1f3'], 'white')).toBe(2);
    expect(userMoveCount(START, ['e2e4', 'e7e5', 'g1f3'], 'black')).toBe(1);
  });
});

describe('scoreFor and describeOutcome', () => {
  it('scores from the user colour', () => {
    expect(scoreFor({ result: '1-0', reason: 'checkmate' }, 'white')).toBe('win');
    expect(scoreFor({ result: '1-0', reason: 'resign' }, 'black')).toBe('loss');
    expect(scoreFor({ result: '1/2-1/2', reason: 'stalemate' }, 'black')).toBe('draw');
  });

  it('describes the result in words', () => {
    expect(describeOutcome({ result: '0-1', reason: 'checkmate' }, 'white')).toBe('You lost by checkmate');
    expect(describeOutcome({ result: '1/2-1/2', reason: 'stalemate' }, 'white')).toBe('Draw by stalemate');
  });
});

describe('sanList', () => {
  it('gives the SAN of each move from the start position', () => {
    expect(sanList(START, ['e2e4', 'e7e5', 'g1f3'])).toEqual(['e4', 'e5', 'Nf3']);
  });
});

describe('takebackMoves', () => {
  it('removes the user last move and the engine reply', () => {
    expect(takebackMoves(START, ['e2e4', 'e7e5', 'g1f3', 'b8c6'], 'white')).toEqual(['e2e4', 'e7e5']);
  });

  it('removes only the engine reply when the user has not moved since', () => {
    expect(takebackMoves(START, ['e2e4', 'e7e5'], 'black')).toEqual(['e2e4']);
  });

  it('removes nothing when the user has not moved', () => {
    expect(takebackMoves(START, ['e2e4'], 'black')).toEqual(['e2e4']);
  });
});
