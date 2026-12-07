import { NextResponse } from 'next/server';
import { sessionCookieOptions, SESSION_COOKIE } from '@/lib/session';
import { clientIpHeaders, fetchRust } from '@/lib/upstream';
import type { AuthVerifyResponse } from '@/lib/types';

export async function POST(req: Request): Promise<Response> {
  const upstream = await fetchRust('/v1/auth/verify', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...clientIpHeaders(req) },
    body: await req.text(),
  });
  const text = await upstream.text();
  if (!upstream.ok) {
    return new Response(text, {
      status: upstream.status,
      headers: { 'content-type': 'application/json' },
    });
  }

  // The token stays server-side: it goes into the HttpOnly cookie and never reaches the browser.
  const { token, user } = JSON.parse(text) as AuthVerifyResponse;
  const res = NextResponse.json({ user });
  res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  return res;
}
