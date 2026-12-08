import { beforeEach, describe, expect, it } from 'vitest';
import { clearAiData, clearLocalData } from './local-data';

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

  it('clears the live reviews cached in this tab (cc:review:*)', async () => {
    window.sessionStorage.setItem('cc:review:g1', '{}');
    window.sessionStorage.setItem('theme', 'dark');
    await clearLocalData();
    expect(window.sessionStorage.getItem('cc:review:g1')).toBeNull();
    expect(window.sessionStorage.getItem('theme')).toBe('dark');
    window.sessionStorage.clear();
  });

  it('the 401 path (clearLocalData) never clears any ccai: key', async () => {
    const aiKeys = {
      'ccai:settings': '{"provider":"groq","key":"k","model":"m"}',
      'ccai:chat': '[]',
      'ccai:cache-index': '["ccai:cache:a"]',
      'ccai:cache:a': '{"summary":"s"}',
    };
    for (const [k, v] of Object.entries(aiKeys)) localStorage.setItem(k, v);
    localStorage.setItem('cc:user:id', '"u1"');
    await clearLocalData();
    for (const [k, v] of Object.entries(aiKeys)) expect(localStorage.getItem(k)).toBe(v);
    expect(localStorage.getItem('cc:user:id')).toBeNull();
  });
});

describe('clearAiData', () => {
  beforeEach(() => localStorage.clear());

  function seed() {
    localStorage.setItem('ccai:settings', '{"provider":"groq","key":"k","model":"m"}');
    localStorage.setItem('ccai:chat', '[]');
    localStorage.setItem('ccai:cache-index', '["ccai:cache:a"]');
    localStorage.setItem('ccai:cache:a', '1');
    localStorage.setItem('ccai:cache:b', '2');
    localStorage.setItem('ccai:note:2026-12-07:512:600:piece_safety', '{"title":"t"}');
    localStorage.setItem('cc:user:id', '"u1"');
    localStorage.setItem('theme', 'dark');
  }

  it('on sign-out (keepKey) clears chat and cache but keeps the key', () => {
    seed();
    clearAiData({ keepKey: true });
    expect(localStorage.getItem('ccai:settings')).not.toBeNull();
    expect(localStorage.getItem('ccai:chat')).toBeNull();
    expect(localStorage.getItem('ccai:cache-index')).toBeNull();
    expect(localStorage.getItem('ccai:cache:a')).toBeNull();
    expect(localStorage.getItem('ccai:cache:b')).toBeNull();
    expect(localStorage.getItem('ccai:note:2026-12-07:512:600:piece_safety')).toBeNull();
    expect(localStorage.getItem('cc:user:id')).not.toBeNull();
    expect(localStorage.getItem('theme')).toBe('dark');
  });

  it('on delete-account (keepKey false) also removes the key', () => {
    seed();
    clearAiData({ keepKey: false });
    expect(localStorage.getItem('ccai:settings')).toBeNull();
    expect(localStorage.getItem('ccai:chat')).toBeNull();
    expect(localStorage.getItem('ccai:cache:a')).toBeNull();
    expect(localStorage.getItem('ccai:note:2026-12-07:512:600:piece_safety')).toBeNull();
  });
});
