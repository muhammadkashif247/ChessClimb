import { describe, expect, it } from 'vitest';
import { isDeviceCode, normalizeDeviceCode } from './device-code';

describe('normalizeDeviceCode', () => {
  it('uppercases and drops dashes and spaces', () => {
    expect(normalizeDeviceCode(' abcd-2345 ')).toBe('ABCD2345');
    expect(normalizeDeviceCode('ab cd 23-45')).toBe('ABCD2345');
  });
});

describe('isDeviceCode', () => {
  it('accepts 8 characters from the alphabet', () => {
    expect(isDeviceCode('ABCD2345')).toBe(true);
    expect(isDeviceCode('ZYXWVUTS')).toBe(true);
  });

  it('rejects wrong length and the ambiguous characters 0, 1, I and O', () => {
    expect(isDeviceCode('ABCD234')).toBe(false);
    expect(isDeviceCode('ABCD23456')).toBe(false);
    expect(isDeviceCode('ABCD0345')).toBe(false);
    expect(isDeviceCode('ABCD1345')).toBe(false);
    expect(isDeviceCode('ABCDI345')).toBe(false);
    expect(isDeviceCode('ABCDO345')).toBe(false);
  });
});
