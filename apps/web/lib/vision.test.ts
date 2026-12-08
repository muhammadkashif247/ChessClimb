import { describe, expect, it } from 'vitest';
import { SQUARES, bestKey, isSquareGuess, loadBest, pickSquare, resolveSide, saveBest } from './vision';

// A plain in-memory Storage stand-in.
function memoryStore(): Pick<Storage, 'getItem' | 'setItem'> & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
  };
}

describe('pickSquare', () => {
  it('covers all 64 squares', () => {
    expect(SQUARES).toHaveLength(64);
    expect(new Set(SQUARES).size).toBe(64);
  });

  it('never repeats the last square, even at the edges of the random range', () => {
    expect(pickSquare('e4', () => 0)).toBe('a1');
    expect(pickSquare('a1', () => 0)).toBe('a2');
    expect(pickSquare('h8', () => 0.999)).toBe('h7');
  });

  it('returns a square when there is no last one', () => {
    expect(pickSquare(null, () => 0)).toBe('a1');
  });
});

describe('resolveSide', () => {
  it('returns a fixed side unchanged', () => {
    expect(resolveSide('black', () => 0)).toBe('black');
    expect(resolveSide('white', () => 0.9)).toBe('white');
  });

  it('picks at random for random', () => {
    expect(resolveSide('random', () => 0.2)).toBe('white');
    expect(resolveSide('random', () => 0.8)).toBe('black');
  });
});

describe('isSquareGuess', () => {
  it('accepts the square name in any case and with spaces around it', () => {
    expect(isSquareGuess('e4', 'e4')).toBe(true);
    expect(isSquareGuess(' E4 ', 'e4')).toBe(true);
  });

  it('rejects another square, an empty box and a malformed name', () => {
    expect(isSquareGuess('e5', 'e4')).toBe(false);
    expect(isSquareGuess('', 'e4')).toBe(false);
    expect(isSquareGuess('e44', 'e4')).toBe(false);
  });
});

describe('best score storage', () => {
  it('keys the best per mode and side', () => {
    expect(bestKey('find', 'white')).toBe('cc:vision:best:find:white');
    expect(bestKey('name', 'black')).toBe('cc:vision:best:name:black');
  });

  it('reads 0 when nothing is saved or the value is junk', () => {
    const store = memoryStore();
    expect(loadBest(store, 'find', 'white')).toBe(0);
    store.data.set(bestKey('find', 'white'), 'lots');
    expect(loadBest(store, 'find', 'white')).toBe(0);
  });

  it('saves only a score that beats the best, and returns the best after the round', () => {
    const store = memoryStore();
    expect(saveBest(store, 'find', 'white', 7)).toBe(7);
    expect(saveBest(store, 'find', 'white', 4)).toBe(7);
    expect(saveBest(store, 'find', 'white', 9)).toBe(9);
    expect(store.data.get('cc:vision:best:find:white')).toBe('9');
  });

  it('keeps White and Black apart', () => {
    const store = memoryStore();
    saveBest(store, 'find', 'white', 12);
    expect(loadBest(store, 'find', 'black')).toBe(0);
  });

  it('keeps find and name apart', () => {
    const store = memoryStore();
    saveBest(store, 'find', 'white', 12);
    expect(loadBest(store, 'name', 'white')).toBe(0);
    saveBest(store, 'name', 'white', 3);
    expect(loadBest(store, 'find', 'white')).toBe(12);
  });

  it('reads the old side-only key as the find-mode best, so no score is lost', () => {
    const store = memoryStore();
    store.data.set('cc:vision:best:black', '8');
    expect(loadBest(store, 'find', 'black')).toBe(8);
    expect(loadBest(store, 'name', 'black')).toBe(0);
    expect(saveBest(store, 'find', 'black', 5)).toBe(8);
    expect(saveBest(store, 'find', 'black', 10)).toBe(10);
  });
});
