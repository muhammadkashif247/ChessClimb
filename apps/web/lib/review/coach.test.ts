import { describe, expect, it } from 'vitest';
import { coachSentence, evalLine, whiteEvalLabel } from './coach';
import type { LiveMove } from './types';

function move(over: Partial<LiveMove>): LiveMove {
  return {
    ply: 2,
    side: 'white',
    played_san: 'Qd6',
    best_san: 'Nc6',
    pv_san: [],
    cp_before: 120,
    mate_before: null,
    cp_after: -240,
    mate_after: null,
    win_before: 55,
    win_after: 40,
    label: 'inaccuracy',
    accuracy: 70,
    ...over,
  };
}

describe('coach line', () => {
  it('names an inaccuracy and the best move', () => {
    expect(coachSentence(move({}))).toBe('Qd6 is an inaccuracy. Best was Nc6.');
  });

  it('says a best move is the best move', () => {
    expect(coachSentence(move({ played_san: 'Nc6', label: 'best', best_san: 'Nc6' }))).toBe('Nc6 is the best move.');
  });

  it('calls a brilliant move brilliant', () => {
    expect(
      coachSentence(
        move({
          played_san: 'Bxf7+',
          best_san: 'Bxf7+',
          label: 'best',
          brilliant: true,
        }),
      ),
    ).toBe('Bxf7+ is a brilliant move.');
  });

  it('shows the evaluation as signed pawns with a true minus sign', () => {
    expect(evalLine(move({}))).toBe('+1.2 → −2.4');
  });

  it('shows mate and the white-side evaluation for a black-to-move position', () => {
    expect(
      evalLine(
        move({
          cp_before: null,
          mate_before: 3,
          cp_after: 0,
          mate_after: null,
        }),
      ),
    ).toBe('#3 → 0.0');
    expect(
      whiteEvalLabel('8/8/8/8/8/8/8/K6k b - - 0 1', {
        best_uci: '',
        cp: 150,
        mate: null,
        pv_uci: [],
      }),
    ).toBe('−1.5');
  });
});
