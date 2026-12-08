import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Engine } from './engine';
import { loadProfile, measureNps, needsMeasure, readDevice, saveProfile } from './device';

const UA = 'Mozilla/5.0 (Macintosh) test';

// Replaces navigator fields for one test. Only the given fields exist, as on a browser without the rest.
function stubNavigator(fields: Record<string, unknown>): void {
  vi.stubGlobal('navigator', fields);
}

function stubViewport(opts: { coarse: boolean; width: number }): void {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: opts.coarse && q === '(pointer: coarse)' }));
  Object.defineProperty(window, 'innerWidth', { value: opts.width, configurable: true });
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  Object.defineProperty(window, 'innerWidth', { value: 1024, configurable: true });
});

describe('readDevice', () => {
  it('reads cores, memory, battery and data saver when the browser has them', async () => {
    stubNavigator({
      hardwareConcurrency: 8,
      deviceMemory: 8,
      connection: { saveData: true },
      getBattery: async () => ({ charging: false, level: 0.5 }),
    });
    stubViewport({ coarse: false, width: 1280 });
    expect(await readDevice()).toEqual({
      cores: 8,
      memoryGb: 8,
      phone: false,
      battery: { charging: false, level: 0.5 },
      saveData: true,
    });
  });

  it('falls back to 2 cores and unknowns when the browser has none of the optional APIs', async () => {
    stubNavigator({});
    stubViewport({ coarse: false, width: 1280 });
    expect(await readDevice()).toEqual({ cores: 2, memoryGb: null, phone: false, battery: null, saveData: false });
  });

  it('falls back to 2 cores when hardwareConcurrency is not a usable number', async () => {
    stubNavigator({ hardwareConcurrency: 0 });
    stubViewport({ coarse: false, width: 1280 });
    expect((await readDevice()).cores).toBe(2);
  });

  it('treats an invalid memory value as unknown', async () => {
    stubNavigator({ deviceMemory: 0 });
    stubViewport({ coarse: false, width: 1280 });
    expect((await readDevice()).memoryGb).toBeNull();
  });

  it('is a phone only when the pointer is coarse and the screen is narrow', async () => {
    stubNavigator({});
    stubViewport({ coarse: true, width: 390 });
    expect((await readDevice()).phone).toBe(true);
    stubViewport({ coarse: true, width: 1024 });
    expect((await readDevice()).phone).toBe(false);
    stubViewport({ coarse: false, width: 390 });
    expect((await readDevice()).phone).toBe(false);
  });

  it('is not a phone when matchMedia is missing', async () => {
    stubNavigator({});
    expect((await readDevice()).phone).toBe(false);
  });

  it('reads battery as null when getBattery throws or rejects', async () => {
    stubViewport({ coarse: false, width: 1280 });
    stubNavigator({
      getBattery: () => {
        throw new Error('denied');
      },
    });
    expect((await readDevice()).battery).toBeNull();
    stubNavigator({ getBattery: () => Promise.reject(new Error('denied')) });
    expect((await readDevice()).battery).toBeNull();
  });

  it('saveData is false unless the connection says so', async () => {
    stubViewport({ coarse: false, width: 1280 });
    stubNavigator({ connection: {} });
    expect((await readDevice()).saveData).toBe(false);
  });
});

describe('measureNps', () => {
  const engineReturning = (r: { nodes: number; ms: number; nps: number | null }) =>
    ({ bench: vi.fn(async () => r) }) as unknown as Pick<Engine, 'bench'>;

  it('benches 300000 nodes and uses the engine nps when it reports one', async () => {
    const engine = engineReturning({ nodes: 15000, ms: 40, nps: 2_000_000 });
    expect(await measureNps(engine)).toBe(2_000_000);
    expect(engine.bench).toHaveBeenCalledWith(300_000);
  });

  it('computes nps from nodes and elapsed time when the engine does not report one', async () => {
    expect(await measureNps(engineReturning({ nodes: 300_000, ms: 500, nps: null }))).toBe(600_000);
  });

  it('is null when no time passed', async () => {
    expect(await measureNps(engineReturning({ nodes: 300_000, ms: 0, nps: null }))).toBeNull();
  });
});

describe('profile storage', () => {
  it('round-trips a saved profile', () => {
    const profile = { nps: 900_000, measuredAt: 1_000, ua: UA };
    saveProfile(profile);
    expect(loadProfile()).toEqual(profile);
  });

  it('reads missing, corrupt or wrongly shaped storage as no profile', () => {
    expect(loadProfile()).toBeNull();
    localStorage.setItem('cc:engine:profile', '{not json');
    expect(loadProfile()).toBeNull();
    localStorage.setItem('cc:engine:profile', JSON.stringify({ nps: 'fast', measuredAt: 1, ua: UA }));
    expect(loadProfile()).toBeNull();
    localStorage.setItem('cc:engine:profile', 'null');
    expect(loadProfile()).toBeNull();
  });

  it('never throws when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(loadProfile()).toBeNull();
    expect(() => saveProfile({ nps: 1, measuredAt: 1, ua: UA })).not.toThrow();
  });
});

describe('needsMeasure', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const now = 100 * DAY;
  const fresh = { nps: 1, measuredAt: now - DAY, ua: UA };

  it('is true when there is no profile', () => {
    expect(needsMeasure(null, now, UA)).toBe(true);
  });

  it('is false for a recent profile from the same browser', () => {
    expect(needsMeasure(fresh, now, UA)).toBe(false);
  });

  it('is true once the profile is older than 14 days', () => {
    expect(needsMeasure({ ...fresh, measuredAt: now - 14 * DAY }, now, UA)).toBe(false);
    expect(needsMeasure({ ...fresh, measuredAt: now - 14 * DAY - 1 }, now, UA)).toBe(true);
  });

  it('is true when the user agent changed', () => {
    expect(needsMeasure(fresh, now, 'another browser')).toBe(true);
  });
});
