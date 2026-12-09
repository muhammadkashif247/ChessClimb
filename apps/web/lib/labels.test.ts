import { describe, expect, it } from 'vitest';
import { MOVE_DOT, MOVE_LABELS, humanize, lossMethodLabel, tagLabel } from './labels';

describe('tagLabel', () => {
  it('maps known tags to plain labels', () => {
    expect(tagLabel('hung_piece')).toBe('Left a piece unprotected');
    expect(tagLabel('early_resign')).toBe('Resigned too early');
    expect(tagLabel('unused_clock_loss')).toBe('Lost with time left on the clock');
  });

  it('turns an unknown tag into a sentence instead of showing the raw key', () => {
    expect(tagLabel('new_tag_x')).toBe('New tag x');
  });
});

describe('humanize', () => {
  it('capitalises the first letter and replaces underscores', () => {
    expect(humanize('some_key')).toBe('Some key');
  });
});

describe('move labels', () => {
  it('has text and a dot colour for every label', () => {
    for (const label of ['best', 'good', 'inaccuracy', 'mistake', 'blunder'] as const) {
      expect(MOVE_LABELS[label]).toBeTruthy();
      expect(MOVE_DOT[label]).toMatch(/^bg-/);
    }
  });
});

describe('lossMethodLabel', () => {
  it('maps chess.com result codes', () => {
    expect(lossMethodLabel('checkmated')).toBe('Checkmated');
    expect(lossMethodLabel('timeout')).toBe('Ran out of time');
  });
});
