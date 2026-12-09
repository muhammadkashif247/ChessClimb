import { describe, expect, it } from 'vitest';
import type { PuzzleOrigin } from './types';
import { evalChange, originHeader, originPrompt, originReveal, reviewHref, reviewPly } from './puzzle-origin';

const base: PuzzleOrigin = {
  game_id: 'g1',
  opp_username: 'alice',
  end_time: '2026-12-09T12:00:00Z',
  color: 'white',
  move_no: 12,
  played_san: 'Ra2',
  best_san: 'Rd1',
  cp_before: 150,
  cp_after: -210,
  mate_before: null,
  mate_after: null,
  kind: 'win',
  tags: [],
};

describe('origin header and prompt', () => {
  it('names the opponent, the date and the move', () => {
    expect(originHeader(base)).toBe('Your game vs alice · 9 Dec 2026 · move 12');
  });

  it('asks for the stronger move on a win puzzle', () => {
    expect(originPrompt(base)).toBe('You played Ra2 here. Find the stronger move.');
  });

  it('asks for the move that holds on a save puzzle', () => {
    expect(originPrompt({ ...base, kind: 'save' })).toBe('You played Ra2 here and it cost you. Find the move that holds.');
  });
});

describe('evalChange and the reveal', () => {
  it('shows the swing in pawns from the user view', () => {
    expect(evalChange(base)).toBe('+1.5 → −2.1');
  });

  it('shows mate as M and the mated side with a minus', () => {
    expect(evalChange({ ...base, cp_before: null, cp_after: null, mate_before: 3, mate_after: -2 })).toBe('M3 → −M2');
  });

  it('is null when a side has no eval', () => {
    expect(evalChange({ ...base, cp_after: null })).toBeNull();
  });

  it('reveals what was played, the change and the best move', () => {
    expect(originReveal(base)).toBe('You played Ra2 (+1.5 → −2.1). Best was Rd1.');
  });

  it('leaves the change out when there is none', () => {
    expect(originReveal({ ...base, cp_after: null })).toBe('You played Ra2. Best was Rd1.');
  });
});

describe('review link', () => {
  it('uses the position after the white move at move 12 (move ply 22, position 23)', () => {
    expect(reviewPly(base)).toBe(23);
    expect(reviewHref(base)).toBe('/review/g1?ply=23');
  });

  it('uses the position after the black move at move 12 (move ply 23, position 24)', () => {
    expect(reviewPly({ ...base, color: 'black' })).toBe(24);
  });
});
