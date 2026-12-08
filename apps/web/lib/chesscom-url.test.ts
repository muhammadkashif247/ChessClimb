import { describe, expect, it } from 'vitest';
import { isChessComUrl } from './chesscom-url';

describe('isChessComUrl', () => {
  it('accepts https://www.chess.com/ pages', () => {
    expect(isChessComUrl('https://www.chess.com/game/live/123')).toBe(true);
  });

  it('rejects lookalike, http, missing and empty URLs', () => {
    expect(isChessComUrl('https://www.chess.com.evil.example/x')).toBe(false);
    expect(isChessComUrl('http://www.chess.com/game/live/123')).toBe(false);
    expect(isChessComUrl('javascript:alert(1)')).toBe(false);
    expect(isChessComUrl('')).toBe(false);
    expect(isChessComUrl(undefined)).toBe(false);
    expect(isChessComUrl(null)).toBe(false);
  });
});
