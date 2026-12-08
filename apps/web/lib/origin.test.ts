import { describe, expect, it } from 'vitest';
import { isCrossOriginRequest, rejectCrossOrigin } from './origin';

const URL_ = 'https://chessclimb.example/api/me';

function req(method: string, origin?: string, host?: string, url = URL_): Request {
  const headers: Record<string, string> = {};
  if (origin !== undefined) headers.origin = origin;
  if (host !== undefined) headers.host = host;
  return new Request(url, { method, headers });
}

describe('rejectCrossOrigin', () => {
  it('allows a same-host POST', () => {
    expect(rejectCrossOrigin(req('POST', 'https://chessclimb.example'))).toBeNull();
  });

  it('allows a POST with no Origin header', () => {
    expect(rejectCrossOrigin(req('POST'))).toBeNull();
  });

  it('refuses a POST from another host with 403 bad_origin', async () => {
    const res = rejectCrossOrigin(req('POST', 'https://evil.example'));
    expect(res?.status).toBe(403);
    expect(await res?.json()).toMatchObject({ error: { code: 'bad_origin' } });
  });

  it('refuses an opaque or malformed Origin', () => {
    expect(rejectCrossOrigin(req('DELETE', 'null'))?.status).toBe(403);
  });

  it('ignores Origin on GET', () => {
    expect(rejectCrossOrigin(req('GET', 'https://evil.example'))).toBeNull();
  });
});

describe('isCrossOriginRequest', () => {
  it('passes same host when req.url carries a different (bind) host', () => {
    const r = req('POST', 'http://localhost:3000', 'localhost:3000', 'http://0.0.0.0:3000/api/me');
    expect(isCrossOriginRequest(r)).toBe(false);
  });

  it('fails a different Origin host even when Host matches req.url', () => {
    const r = req('POST', 'https://evil.example', 'chessclimb.example');
    expect(isCrossOriginRequest(r)).toBe(true);
  });

  it('falls back to req.url host when there is no Host header', () => {
    expect(isCrossOriginRequest(req('POST', 'https://chessclimb.example'))).toBe(false);
    expect(isCrossOriginRequest(req('POST', 'https://evil.example'))).toBe(true);
  });
});
