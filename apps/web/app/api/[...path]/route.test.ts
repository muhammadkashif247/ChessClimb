import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import * as route from './route';
import { allowedMethods } from '@/lib/bff-allowlist';

describe('BFF route exports', () => {
  it.each(allowedMethods())('exports a handler for every allowlisted method (%s)', (method) => {
    expect(typeof (route as Record<string, unknown>)[method]).toBe('function');
  });
});

describe('BFF cross-origin guard', () => {
  it('refuses a cross-origin POST with 403 bad_origin before any other check', async () => {
    const req = new NextRequest('https://chessclimb.example/api/puzzles/abc/attempt', {
      method: 'POST',
      headers: { origin: 'https://evil.example' },
    });
    const res = await route.POST(req, { params: Promise.resolve({ path: ['puzzles', 'abc', 'attempt'] }) });
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: { code: 'bad_origin' } });
  });
});
