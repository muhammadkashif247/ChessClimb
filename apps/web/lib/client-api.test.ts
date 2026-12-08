import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clientApi, ClientApiError } from './client-api';

describe('clientApi PUT and DELETE', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends PUT with a JSON body and returns undefined on 204', async () => {
    const fn = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fn);

    await expect(clientApi('/lessons/x', { method: 'PUT', body: { model: 'm' } })).resolves.toBeUndefined();
    const [url, init] = fn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/lessons/x');
    expect(init.method).toBe('PUT');
    expect(init.body).toBe('{"model":"m"}');
  });

  it('keeps the contract error code on a 400 so callers can match it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{"error":{"code":"bad_lesson","message":"Bad"}}', { status: 400 })),
    );

    const err = await clientApi('/lessons/x', { method: 'PUT', body: {} }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ClientApiError);
    expect((err as ClientApiError).status).toBe(400);
    expect((err as ClientApiError).code).toBe('bad_lesson');
  });

  it('exposes the url a 502 names, so the review can link to the game', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{"error":{"code":"chesscom_unavailable","message":"down","url":"https://www.chess.com/game/live/1"}}', { status: 502 })),
    );

    const err = await clientApi('/games/x/moves').catch((e: unknown) => e);
    expect((err as ClientApiError).status).toBe(502);
    expect((err as ClientApiError).url).toBe('https://www.chess.com/game/live/1');
  });

  it('sends DELETE without a body', async () => {
    const fn = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fn);

    await clientApi('/me', { method: 'DELETE' });
    const [, init] = fn.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.method).toBe('DELETE');
    expect(init.body).toBeUndefined();
  });
});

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
