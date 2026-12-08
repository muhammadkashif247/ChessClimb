import { afterEach, describe, expect, it, vi } from 'vitest';
import { LOW_POWER_KEY, getLowPower, setLowPower } from './low-power';

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('low-power setting', () => {
  it('is off by default and remembers what was set', () => {
    expect(getLowPower()).toBe(false);
    setLowPower(true);
    expect(localStorage.getItem(LOW_POWER_KEY)).toBe('true');
    expect(getLowPower()).toBe(true);
    setLowPower(false);
    expect(getLowPower()).toBe(false);
  });

  it('reads as off when storage throws, and does not throw on write', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(getLowPower()).toBe(false);
    expect(() => setLowPower(true)).not.toThrow();
  });
});
