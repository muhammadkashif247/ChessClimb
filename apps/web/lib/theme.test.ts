import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apply, readPref, resolve, setPref, THEME_INIT_SCRIPT, THEME_KEY, writePref } from './theme';

type Listener = (e: { matches: boolean }) => void;

// A matchMedia stub whose dark flag the test controls and whose change listeners it can fire.
function stubDarkQuery(initialDark: boolean) {
  const listeners = new Set<Listener>();
  const state = { dark: initialDark };
  const query = {
    get matches() {
      return state.dark;
    },
    addEventListener: (_: string, l: Listener) => listeners.add(l),
    removeEventListener: (_: string, l: Listener) => listeners.delete(l),
  };
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => query });
  return {
    setDark(dark: boolean) {
      state.dark = dark;
      listeners.forEach((l) => l({ matches: dark }));
    },
    listenerCount: () => listeners.size,
  };
}

describe('readPref and writePref', () => {
  it('defaults to system for a missing or unknown value', () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    expect(readPref(storage)).toBe('system');
    store.set(THEME_KEY, 'sepia');
    expect(readPref(storage)).toBe('system');
  });

  it('reads and writes the cc:theme key', () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    writePref('dark', storage);
    expect(store.get('cc:theme')).toBe('dark');
    expect(readPref(storage)).toBe('dark');
  });

  it('falls back to system when storage throws', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('full');
      },
    };
    expect(readPref(broken)).toBe('system');
    expect(() => writePref('light', broken)).not.toThrow();
  });
});

describe('resolve', () => {
  it('follows the OS for system and ignores it for an explicit choice', () => {
    expect(resolve('system', true)).toBe('dark');
    expect(resolve('system', false)).toBe('light');
    expect(resolve('light', true)).toBe('light');
    expect(resolve('dark', false)).toBe('dark');
  });
});

describe('apply', () => {
  beforeEach(() => {
    delete document.documentElement.dataset.theme;
    document.documentElement.style.colorScheme = '';
  });
  afterEach(() => {
    apply('light');
  });

  it('sets data-theme and color-scheme on <html>', () => {
    stubDarkQuery(false);
    apply('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');
    apply('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');
  });

  it('system follows the OS live and stops listening when a fixed theme is chosen', () => {
    const query = stubDarkQuery(false);
    apply('system');
    expect(document.documentElement.dataset.theme).toBe('light');
    query.setDark(true);
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(query.listenerCount()).toBe(1);

    apply('light');
    expect(query.listenerCount()).toBe(0);
    query.setDark(false);
    query.setDark(true);
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('setPref saves the choice and applies it', () => {
    stubDarkQuery(true);
    setPref('light');
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    localStorage.removeItem(THEME_KEY);
  });
});

describe('THEME_INIT_SCRIPT', () => {
  // Runs the pre-paint script against the current window with a chosen stored value and OS setting.
  function runInit(stored: string | null, dark: boolean) {
    stubDarkQuery(dark);
    if (stored === null) localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, stored);
    delete document.documentElement.dataset.theme;
    document.documentElement.style.colorScheme = '';
    new Function(THEME_INIT_SCRIPT)();
    return document.documentElement.dataset.theme;
  }

  it('sets the theme before paint for each stored value', () => {
    expect(runInit('dark', false)).toBe('dark');
    expect(runInit('light', true)).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(runInit('system', true)).toBe('dark');
    expect(runInit(null, false)).toBe('light');
    expect(runInit('garbage', true)).toBe('dark');
    localStorage.removeItem(THEME_KEY);
  });

  it('imports nothing and stays small', () => {
    expect(THEME_INIT_SCRIPT).not.toMatch(/\bimport\b|require\(/);
    expect(THEME_INIT_SCRIPT.length).toBeLessThan(400);
  });

  it('does not throw when storage is unavailable', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    stubDarkQuery(true);
    expect(() => new Function(THEME_INIT_SCRIPT)()).not.toThrow();
    spy.mockRestore();
  });
});
