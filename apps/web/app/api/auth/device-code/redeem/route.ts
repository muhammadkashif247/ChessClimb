import { NextResponse } from 'next/server';
import { rejectCrossOrigin } from '@/lib/origin';
import { sessionCookieOptions, SESSION_COOKIE } from '@/lib/session';
import { clientIpHeaders, fetchRust } from '@/lib/upstream';
import { parseVerifyBody } from '@/lib/verify-body';

// Signs this browser in with a code issued on another signed-in device. Same cookie handling as /auth/verify.
export async function POST(req: Request): Promise<Response> {
  const denied = rejectCrossOrigin(req);
  if (denied) return denied;
  const upstream = await fetchRust('/v1/auth/device-code/redeem', {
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

  const parsed = parseVerifyBody(text);
  if (!parsed) {
    return Response.json(
      { error: { code: 'bad_upstream', message: 'The ChessClimb server sent an unexpected reply.' } },
      { status: 502 },
    );
  }

  // The token stays server-side: it goes into the HttpOnly cookie and never reaches the browser.
  const res = NextResponse.json({ user: parsed.user });
  res.cookies.set(SESSION_COOKIE, parsed.token, sessionCookieOptions());
  return res;
}
