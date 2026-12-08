import { describe, expect, it } from 'vitest';
import type { LiveMove } from './types';
import { moveSentence } from './walkthrough';

function move(over: Partial<LiveMove>): LiveMove {
  return {
    ply: 0,
    side: 'white',
    played_san: 'Nf3',
    best_san: 'd4',
    pv_san: ['d4'],
    cp_before: 0,
    mate_before: null,
    cp_after: 0,
    mate_after: null,
    win_before: 50.4,
    win_after: 50.2,
    label: 'good',
    accuracy: 99,
    ...over,
  };
}

describe('moveSentence', () => {
  it('calls the engine top choice best', () => {
    expect(moveSentence(move({ label: 'best', played_san: 'd4' }))).toBe('d4 is the engine’s top choice.');
  });

  it('says a good move keeps the balance', () => {
    expect(moveSentence(move({ label: 'good' }))).toBe('Nf3 keeps the balance.');
  });

  it('gives the win chance before and after from the mover’s view, rounded, with the better move', () => {
    const m = move({ label: 'blunder', played_san: 'Qh5', best_san: 'Nc3', win_before: 61.6, win_after: 38.2 });
    expect(moveSentence(m)).toBe('Qh5 is a blunder: the win chance goes from 62% to 38%. Better was Nc3.');
  });

  it('uses the right article for an inaccuracy and a mistake', () => {
    const inacc = moveSentence(move({ label: 'inaccuracy', win_before: 55, win_after: 48 }));
    expect(inacc).toBe('Nf3 is an inaccuracy: the win chance goes from 55% to 48%. Better was d4.');
    const mistake = moveSentence(move({ label: 'mistake', win_before: 55, win_after: 40 }));
    expect(mistake).toBe('Nf3 is a mistake: the win chance goes from 55% to 40%. Better was d4.');
  });
});
