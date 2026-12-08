import { NextResponse, type NextRequest } from 'next/server';
import { rejectCrossOrigin } from '@/lib/origin';
import { SESSION_COOKIE } from '@/lib/session';
import { clientIpHeaders, fetchRust } from '@/lib/upstream';

// Always clears the cookie, even if the upstream call fails (the session may already be gone).
// The upstream status is returned on failure so the client can say "logged out on this device".
export async function POST(req: NextRequest): Promise<Response> {
  const denied = rejectCrossOrigin(req);
  if (denied) return denied;
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  let status = 204;
  if (token) {
    const upstream = await fetchRust('/v1/auth/logout', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, ...clientIpHeaders(req) },
    });
    if (!upstream.ok) {
      status = upstream.status;
      console.error(`logout: upstream /v1/auth/logout failed with status ${upstream.status}`);
    }
  }
  const res = new NextResponse(null, { status });
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
