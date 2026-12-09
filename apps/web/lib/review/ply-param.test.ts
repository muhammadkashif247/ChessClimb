import { describe, expect, it } from 'vitest';
import { parsePly } from './ply-param';

describe('parsePly', () => {
  it('reads a whole number of plies', () => {
    expect(parsePly('12')).toBe(12);
    expect(parsePly('0')).toBe(0);
    expect(parsePly(['7', '9'])).toBe(7);
  });

  it('is null when absent or not a whole number', () => {
    expect(parsePly(undefined)).toBeNull();
    expect(parsePly('')).toBeNull();
    expect(parsePly('-1')).toBeNull();
    expect(parsePly('1.5')).toBeNull();
    expect(parsePly('e4')).toBeNull();
  });
});
