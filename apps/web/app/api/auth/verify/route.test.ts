import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST } from './route';

afterEach(() => vi.unstubAllGlobals());

describe('POST /api/auth/verify', () => {
  it('answers 502 bad_upstream when a 200 body is not JSON, and sets no cookie', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('not json', { status: 200 })));
    const res = await POST(
      new Request('https://chessclimb.example/api/auth/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ verification_id: 'v1' }),
      }),
    );
    expect(res.status).toBe(502);
    expect(await res.json()).toMatchObject({ error: { code: 'bad_upstream' } });
    expect(res.headers.get('set-cookie')).toBeNull();
  });
});
