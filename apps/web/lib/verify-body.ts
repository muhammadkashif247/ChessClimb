import type { AuthVerifyResponse } from './types';

// Parses a 2xx /v1/auth/verify body. Anything that is not {token, user} is a contract break (the route answers 502).
export function parseVerifyBody(text: string): AuthVerifyResponse | null {
  try {
    const body = JSON.parse(text) as Partial<AuthVerifyResponse> | null;
    return body && typeof body.token === 'string' && body.user ? (body as AuthVerifyResponse) : null;
  } catch {
    return null;
  }
}
