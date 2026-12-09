import { describe, expect, it } from 'vitest';
import { explainLine } from './explain-line';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
// Ra8 is mate: the black king on g8 is boxed in by its own pawns.
const BACK_RANK = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1';

describe('explainLine', () => {
  it('describes an opponent move in the second person', () => {
    const steps = explainLine(START, ['e2e4'], 'white');
    expect(steps).toHaveLength(1);
    expect(steps[0].sentence).toBe('You move the pawn to e4.');
    expect(steps[0].from).toBe('e2');
    expect(steps[0].to).toBe('e4');
    expect(steps[0].fen).toBe(START);
  });

  it('uses "Your opponent" when the other side moves, and adds the verb -s', () => {
    const steps = explainLine(START, ['e2e4', 'e7e5'], 'white');
    expect(steps[1].sentence).toBe('Your opponent moves the pawn to e5.');
  });

  it('names a captured piece as the user’s when the opponent takes it', () => {
    const fromBlack = explainLine(START, ['e2e4', 'd7d5', 'e4d5'], 'black');
    expect(fromBlack[2].sentence).toBe('Your opponent takes your pawn on d5.');
    const fromWhite = explainLine(START, ['e2e4', 'd7d5', 'e4d5'], 'white');
    expect(fromWhite[2].sentence).toBe('You take the opponent’s pawn on d5.');
  });

  it('adds ", with check" before the period when the move gives check', () => {
    // 1.e4 f5 2.Qh5+ : the queen checks the king on e8 along h5-g6-f7-e8.
    const steps = explainLine(START, ['e2e4', 'f7f5', 'd1h5'], 'white');
    expect(steps[1].sentence).toBe('Your opponent moves the pawn to f5.');
    expect(steps[2].sentence).toBe('You move the queen to h5, with check.');
  });

  it('ends a mating move with checkmate', () => {
    const steps = explainLine(BACK_RANK, ['a1a8'], 'black');
    expect(steps[0].sentence).toBe('Your opponent moves the rook to a8, checkmate.');
  });

  it('keeps at most four steps', () => {
    const steps = explainLine(START, ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'], 'white');
    expect(steps).toHaveLength(4);
  });

  it('stops at an illegal move and returns the steps before it', () => {
    const steps = explainLine(START, ['e2e4', 'e2e4'], 'white');
    expect(steps).toHaveLength(1);
  });

  it('returns nothing for an unreadable FEN', () => {
    expect(explainLine('not a fen', ['e2e4'], 'white')).toEqual([]);
  });

  it('says en passant without naming the square of the captured pawn', () => {
    // White pawn on e5, black has just played d7-d5: exd6 e.p.
    const EN_PASSANT = 'rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3';
    expect(explainLine(EN_PASSANT, ['e5d6'], 'white')[0].sentence).toBe(
      'You take the opponent’s pawn en passant.',
    );
    expect(explainLine(EN_PASSANT, ['e5d6'], 'black')[0].sentence).toBe(
      'Your opponent takes your pawn en passant.',
    );
  });

  it('says a promotion, with the promoted piece and square', () => {
    const PROMOTE = '8/4P3/k7/8/8/8/8/4K3 w - - 0 1';
    expect(explainLine(PROMOTE, ['e7e8q'], 'white')[0].sentence).toBe('You promote a pawn to a queen on e8.');
    expect(explainLine(PROMOTE, ['e7e8q'], 'black')[0].sentence).toBe(
      'Your opponent promotes a pawn to a queen on e8.',
    );
  });

  it('says a promotion that captures, naming the captured piece', () => {
    // White pawn on d7 takes the black rook on e8 and promotes.
    const CAPTURE_PROMOTE = '4r3/3P4/7k/8/8/8/8/4K3 w - - 0 1';
    expect(explainLine(CAPTURE_PROMOTE, ['d7e8q'], 'white')[0].sentence).toBe(
      'You take the opponent’s rook on e8 and promote to a queen.',
    );
    expect(explainLine(CAPTURE_PROMOTE, ['d7e8q'], 'black')[0].sentence).toBe(
      'Your opponent takes your rook on e8 and promotes to a queen.',
    );
  });

  it('says castling, and adds the check suffix when the castle gives check', () => {
    const CASTLE = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
    expect(explainLine(CASTLE, ['e1g1'], 'white')[0].sentence).toBe('You castle.');
    expect(explainLine(CASTLE, ['e1g1'], 'black')[0].sentence).toBe('Your opponent castles.');
    // The rook lands on f1 and checks the black king on f8 down the open f-file.
    const CHECK_CASTLE = '5k2/8/8/8/8/8/8/4K2R w K - 0 1';
    expect(explainLine(CHECK_CASTLE, ['e1g1'], 'white')[0].sentence).toBe('You castle, with check.');
  });
});
