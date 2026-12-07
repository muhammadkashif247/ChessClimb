import { beforeEach, describe, expect, it } from 'vitest';
import { clearLocalData } from './local-data';

describe('clearLocalData', () => {
  beforeEach(() => localStorage.clear());

  it('removes only the app cc: keys', async () => {
    localStorage.setItem('cc:puzzles:queue', '[]');
    localStorage.setItem('cc:user:id', '"u1"');
    localStorage.setItem('theme', 'dark');
    await clearLocalData();
    expect(localStorage.getItem('cc:puzzles:queue')).toBeNull();
    expect(localStorage.getItem('cc:user:id')).toBeNull();
    expect(localStorage.getItem('theme')).toBe('dark');
  });
});
