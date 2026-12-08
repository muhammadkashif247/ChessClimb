import { describe, expect, it } from 'vitest';
import { rejectCrossOrigin } from './origin';

const URL_ = 'https://chessclimb.example/api/me';

function req(method: string, origin?: string): Request {
  const headers: Record<string, string> = origin === undefined ? {} : { origin };
  return new Request(URL_, { method, headers });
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
