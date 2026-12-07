import { describe, expect, it } from 'vitest';
import { clientIpHeaders } from './upstream';

function reqWith(headers: Record<string, string>): Request {
  return new Request('http://localhost/api/auth/start', { method: 'POST', headers });
}

describe('clientIpHeaders', () => {
  it('prefers cf-connecting-ip and sends it as both headers', () => {
    const req = reqWith({ 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-for': '198.51.100.1, 10.0.0.2' });
    expect(clientIpHeaders(req)).toEqual({ 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-for': '203.0.113.7' });
  });

  it('falls back to the first x-forwarded-for hop without cf-connecting-ip', () => {
    const req = reqWith({ 'x-forwarded-for': '2001:db8::1, 10.0.0.2' });
    expect(clientIpHeaders(req)).toEqual({ 'x-forwarded-for': '2001:db8::1' });
  });

  it('returns nothing when no client IP header is present', () => {
    expect(clientIpHeaders(reqWith({ 'user-agent': 'test' }))).toEqual({});
  });

  it('ignores values that are not an IP address', () => {
    expect(clientIpHeaders(reqWith({ 'cf-connecting-ip': 'evil, 1.2.3.4' }))).toEqual({});
  });
});
