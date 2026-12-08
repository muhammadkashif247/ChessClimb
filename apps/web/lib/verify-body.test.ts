import { describe, expect, it } from 'vitest';
import { parseVerifyBody } from './verify-body';

describe('parseVerifyBody', () => {
  it('accepts a {token, user} body', () => {
    expect(parseVerifyBody('{"token":"t","user":{"id":"u"}}')).toEqual({ token: 't', user: { id: 'u' } });
  });

  it('rejects malformed JSON, a missing token, and a missing user', () => {
    expect(parseVerifyBody('<html>')).toBeNull();
    expect(parseVerifyBody('{"user":{"id":"u"}}')).toBeNull();
    expect(parseVerifyBody('{"token":"t"}')).toBeNull();
  });
});
