import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadLast, parseSavedGame } from './storage';

const saved = {
  strength: 800,
  color: 'white',
  takebacks: true,
  moves_uci: ['e2e4'],
  hints: 1,
  started_at: '2026-01-01T00:00:00.000Z',
};

describe('parseSavedGame', () => {
  it('keeps a well-formed game', () => {
    expect(parseSavedGame(saved)).toEqual(saved);
  });

  it('rejects anything else, so a bad value starts a new game', () => {
    expect(parseSavedGame(null)).toBeNull();
    expect(parseSavedGame('x')).toBeNull();
    expect(parseSavedGame({ ...saved, color: 'random' })).toBeNull();
    expect(parseSavedGame({ ...saved, moves_uci: [1] })).toBeNull();
    expect(parseSavedGame({ ...saved, takebacks: 'yes' })).toBeNull();
  });
});

describe('resigned flag', () => {
  it('keeps a boolean flag and rejects a non-boolean one', () => {
    expect(parseSavedGame({ ...saved, resigned: true })).toEqual({ ...saved, resigned: true });
    expect(parseSavedGame({ ...saved, resigned: 'yes' })).toBeNull();
  });
});

describe('loadLast', () => {
  const last = {
    id: 'local:2026-01-01T00:00:00.000Z',
    url: '',
    color: 'white',
    result: '1-0',
    end_time: '2026-01-01T00:10:00.000Z',
    white: { username: 'You', rating: null },
    black: { username: 'Computer (about 800)', rating: null },
    moves_uci: ['e2e4'],
    clocks: [],
    started_at: '2026-01-01T00:00:00.000Z',
  };

  function stored(value: unknown) {
    const store = new Map<string, string>([['cc:play:last', JSON.stringify(value)]]);
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem() {}, removeItem() {} } });
  }

  afterEach(() => vi.unstubAllGlobals());

  it('returns a well-formed finished game', () => {
    stored(last);
    expect(loadLast()).toEqual(last);
  });

  it('returns null when the colour, names or result are missing or the wrong type', () => {
    stored({ ...last, color: 'random' });
    expect(loadLast()).toBeNull();
    stored({ ...last, white: { rating: null } });
    expect(loadLast()).toBeNull();
    stored({ ...last, black: { username: 3, rating: null } });
    expect(loadLast()).toBeNull();
    stored({ ...last, result: 1 });
    expect(loadLast()).toBeNull();
  });
});
