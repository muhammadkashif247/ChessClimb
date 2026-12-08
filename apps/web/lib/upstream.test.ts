import { afterEach, describe, expect, it, vi } from 'vitest';
import { clientIpHeaders, fetchRust } from './upstream';

function reqWith(headers: Record<string, string>): Request {
  return new Request('http://localhost/api/auth/start', { method: 'POST', headers });
}

describe('clientIpHeaders', () => {
  it('ignores a spoofed cf-connecting-ip and uses x-real-ip', () => {
    const req = reqWith({ 'cf-connecting-ip': '192.0.2.66', 'x-real-ip': '203.0.113.7' });
    expect(clientIpHeaders(req)).toEqual({ 'x-client-ip': '203.0.113.7' });
  });

  it('sends nothing for a spoofed cf-connecting-ip alone', () => {
    expect(clientIpHeaders(reqWith({ 'cf-connecting-ip': '192.0.2.66' }))).toEqual({});
  });

  it('falls back to the first x-forwarded-for hop without x-real-ip', () => {
    const req = reqWith({ 'x-forwarded-for': '2001:db8::1, 10.0.0.2' });
    expect(clientIpHeaders(req)).toEqual({ 'x-client-ip': '2001:db8::1' });
  });

  it('returns nothing when no client IP header is present', () => {
    expect(clientIpHeaders(reqWith({ 'user-agent': 'test' }))).toEqual({});
  });

  it('ignores values that are not an IP address', () => {
    expect(clientIpHeaders(reqWith({ 'x-real-ip': 'evil, 1.2.3.4' }))).toEqual({});
  });
});

describe('fetchRust secret header', () => {
  const saved = process.env.API_SHARED_SECRET;

  afterEach(() => {
    vi.unstubAllGlobals();
    if (saved === undefined) delete process.env.API_SHARED_SECRET;
    else process.env.API_SHARED_SECRET = saved;
  });

  function stubFetch() {
    const fn = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fn);
    return fn;
  }

  it('sends X-Api-Secret on every upstream request when the secret is set', async () => {
    process.env.API_SHARED_SECRET = 's3cret';
    const fn = stubFetch();
    await fetchRust('/v1/me', { method: 'GET', headers: { accept: 'application/json' } });
    await fetchRust('/v1/sync/step', { method: 'POST' });
    for (const [, init] of fn.mock.calls as unknown as [string, RequestInit][]) {
      expect(new Headers(init.headers).get('x-api-secret')).toBe('s3cret');
    }
    const [, first] = fn.mock.calls[0] as unknown as [string, RequestInit];
    expect(new Headers(first.headers).get('accept')).toBe('application/json');
  });

  it('sends no secret header when the env var is unset', async () => {
    delete process.env.API_SHARED_SECRET;
    const fn = stubFetch();
    await fetchRust('/v1/me');
    const [, init] = fn.mock.calls[0] as unknown as [string, RequestInit];
    expect(new Headers(init.headers).has('x-api-secret')).toBe(false);
  });
});
