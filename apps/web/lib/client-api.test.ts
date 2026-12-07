import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clientApi, ClientApiError } from './client-api';

describe('clientApi 401 handling', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('clears cc: keys before the error is thrown on an expired session', async () => {
    localStorage.setItem('cc:puzzles:queue', '{"user_id":"u1","items":[]}');
    localStorage.setItem('theme', 'dark');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{"error":{"code":"unauthorized","message":"Sign in first"}}', { status: 401 })),
    );

    const err = await clientApi('/puzzles/next').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ClientApiError);
    expect((err as ClientApiError).status).toBe(401);
    expect(localStorage.getItem('cc:puzzles:queue')).toBeNull();
    expect(localStorage.getItem('theme')).toBe('dark');
  });
});
