import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST } from './route';

afterEach(() => vi.unstubAllGlobals());

const request = () =>
  new Request('https://chessclimb.example/api/auth/device-code/redeem', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code: 'ABCD2345' }),
  });

describe('POST /api/auth/device-code/redeem', () => {
  it('sets the session cookie and keeps the token out of the body', async () => {
    const user = { id: 'u1', username: 'kashifrb' };
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ token: 'tok-secret', user })));
    const res = await POST(request());
    expect(res.status).toBe(200);
    const cookie = res.headers.get('set-cookie') ?? '';
    expect(cookie).toContain('cc_session=tok-secret');
    expect(cookie.toLowerCase()).toContain('httponly');
    expect(await res.text()).not.toContain('tok-secret');
  });

  it('refuses a cross-origin request with 403 before reaching the server', async () => {
    const fetchSpy = vi.fn(async () => Response.json({ token: 'tok-secret', user: {} }));
    vi.stubGlobal('fetch', fetchSpy);
    const res = await POST(
      new Request('https://chessclimb.example/api/auth/device-code/redeem', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: 'https://evil.example' },
        body: JSON.stringify({ code: 'ABCD2345' }),
      }),
    );
    expect(res.status).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  it('relays an upstream refusal and sets no cookie', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({ error: { code: 'invalid_device_code', message: 'nope' } }, { status: 400 }),
      ),
    );
    const res = await POST(request());
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: 'invalid_device_code' } });
    expect(res.headers.get('set-cookie')).toBeNull();
  });
});
