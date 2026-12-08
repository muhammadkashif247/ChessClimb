import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PROVIDERS, baseUrlFor, getSettings, removeSettings, saveSettings, SETTINGS_KEY } from './settings';

const env = process.env as Record<string, string | undefined>;

beforeEach(() => {
  window.localStorage.clear();
  delete env.NEXT_PUBLIC_APP_ENV;
  delete env.NEXT_PUBLIC_AI_BASE_URL_OVERRIDE;
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('key store', () => {
  it('returns null when nothing is saved', () => {
    expect(getSettings()).toBeNull();
  });

  it('round-trips, then removes the key', () => {
    saveSettings({ provider: 'groq', key: 'gsk_test_1', model: 'm1' });
    expect(window.localStorage.getItem(SETTINGS_KEY)).toBe('{"provider":"groq","key":"gsk_test_1","model":"m1"}');
    expect(getSettings()).toEqual({ provider: 'groq', key: 'gsk_test_1', model: 'm1' });
    removeSettings();
    expect(getSettings()).toBeNull();
  });

  it('ignores a corrupt entry, an unknown provider or an empty key', () => {
    window.localStorage.setItem(SETTINGS_KEY, '{not json');
    expect(getSettings()).toBeNull();
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({ provider: 'acme', key: 'k', model: 'm' }));
    expect(getSettings()).toBeNull();
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({ provider: 'groq', key: '', model: 'm' }));
    expect(getSettings()).toBeNull();
  });

  it('fills the provider default model when none is set', () => {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({ provider: 'openrouter', key: 'k', model: '' }));
    expect(getSettings()?.model).toBe(PROVIDERS.openrouter.defaultModel);
  });
});

describe('baseUrlFor', () => {
  it('uses the provider base URLs by default', () => {
    expect(baseUrlFor('groq')).toBe('https://api.groq.com/openai/v1');
    expect(baseUrlFor('openrouter')).toBe('https://openrouter.ai/api/v1');
  });

  it('honours the override only in the test build', () => {
    env.NEXT_PUBLIC_AI_BASE_URL_OVERRIDE = 'http://localhost:9999/v1';
    expect(baseUrlFor('groq')).toBe('https://api.groq.com/openai/v1');
    env.NEXT_PUBLIC_APP_ENV = 'prod';
    expect(baseUrlFor('groq')).toBe('https://api.groq.com/openai/v1');
    env.NEXT_PUBLIC_APP_ENV = 'test';
    expect(baseUrlFor('groq')).toBe('http://localhost:9999/v1');
  });
});
