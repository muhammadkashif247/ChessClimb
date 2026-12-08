import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  START_FEN,
  currentFen,
  formatScore,
  lastMove,
  lineSan,
  loadLine,
  makeMove,
  parseSettings,
  pvToSan,
  stepBack,
  stepForward,
  validFen,
} from './analysis-board';

describe('formatScore', () => {
  it('shows centipawns as pawns from White, flipping for Black to move', () => {
    expect(formatScore({ cp: 120, mate: null }, 'w')).toBe('+1.2');
    expect(formatScore({ cp: 50, mate: null }, 'b')).toBe('-0.5');
    expect(formatScore({ cp: -50, mate: null }, 'w')).toBe('-0.5');
    expect(formatScore({ cp: 0, mate: null }, 'b')).toBe('0.0');
  });

  it('shows mate in moves from White, with a sign', () => {
    expect(formatScore({ cp: null, mate: 3 }, 'w')).toBe('#3');
    expect(formatScore({ cp: null, mate: 2 }, 'b')).toBe('#-2');
    expect(formatScore({ cp: null, mate: -2 }, 'w')).toBe('#-2');
  });
});

describe('pvToSan', () => {
  it('turns the first moves of a PV into SAN', () => {
    expect(pvToSan(START_FEN, ['e2e4', 'e7e5', 'g1f3'])).toEqual(['e4', 'e5', 'Nf3']);
  });

  it('caps at the limit and stops at an illegal move', () => {
    expect(pvToSan(START_FEN, ['e2e4', 'e7e5', 'g1f3', 'b8c6'], 2)).toEqual(['e4', 'e5']);
    expect(pvToSan(START_FEN, ['e2e4', 'e2e4', 'g1f3'])).toEqual(['e4']);
  });
});

describe('move line', () => {
  it('a free move extends the line; Back and Forward walk it', () => {
    let line = loadLine(START_FEN)!;
    line = makeMove(line, 'e2e4')!;
    line = makeMove(line, 'e7e5')!;
    expect(lineSan(line)).toEqual(['e4', 'e5']);
    line = stepBack(line);
    expect(lastMove(line)).toBe('e2e4');
    line = stepForward(line);
    expect(lastMove(line)).toBe('e7e5');
  });

  it('a move made mid-line cuts off the rest of the line', () => {
    let line = makeMove(loadLine(START_FEN)!, 'e2e4')!;
    line = makeMove(line, 'e7e5')!;
    line = stepBack(line);
    line = makeMove(line, 'c7c5')!;
    expect(lineSan(line)).toEqual(['e4', 'c5']);
    expect(stepForward(line)).toEqual(line);
  });

  it('an illegal move returns null and leaves the line alone', () => {
    const line = loadLine(START_FEN)!;
    expect(makeMove(line, 'e2e5')).toBeNull();
    expect(currentFen(line)).toBe(START_FEN);
  });

  it('stepping past either end does nothing', () => {
    const line = loadLine(START_FEN)!;
    expect(stepBack(line)).toBe(line);
    expect(stepForward(line)).toBe(line);
  });
});

describe('loadLine', () => {
  it('loads a FEN as the start position', () => {
    const line = loadLine('8/8/8/8/8/8/8/K6k w - - 0 1');
    expect(line && currentFen(line)).toBe('8/8/8/8/8/8/8/K6k w - - 0 1');
  });

  it('loads a PGN and rewinds to its start, so Back goes to the first move', () => {
    const line = loadLine('1. e4 e5 2. Nf3 *')!;
    expect(lineSan(line)).toEqual(['e4', 'e5', 'Nf3']);
    // Shows the end of the game; the line starts from the standard position.
    expect(currentFen(line)).toBe('rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2');
    expect(line.fens[0]).toBe(START_FEN);
  });

  it('returns null for text that is neither a FEN nor a PGN', () => {
    expect(loadLine('hello there')).toBeNull();
    expect(loadLine('1. e4 e9')).toBeNull();
    expect(loadLine('   ')).toBeNull();
  });
});

describe('validFen', () => {
  it('returns null for a broken FEN', () => {
    expect(validFen('not a fen')).toBeNull();
    expect(validFen(undefined)).toBeNull();
    expect(validFen(START_FEN)).toBe(START_FEN);
  });
});

describe('parseSettings', () => {
  it('reads saved depth and lines', () => {
    expect(parseSettings('{"depth":22,"lines":3}')).toEqual({ depth: 22, lines: 3 });
  });

  it('falls back per field when a value is missing or out of range', () => {
    expect(parseSettings('{"depth":40,"lines":2}')).toEqual({ depth: 16, lines: 2 });
    expect(parseSettings('{"depth":12}')).toEqual({ depth: 12, lines: 2 });
  });

  it('uses the defaults for nothing saved or broken JSON', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{bad')).toEqual(DEFAULT_SETTINGS);
  });
});
