import type { NextRequest } from 'next/server';
import { isAllowedPath } from '@/lib/bff-allowlist';
import { rejectCrossOrigin } from '@/lib/origin';
import { SESSION_COOKIE } from '@/lib/session';
import { clientIpHeaders, fetchRust, relay } from '@/lib/upstream';

type Ctx = { params: Promise<{ path: string[] }> };

function json(body: unknown, status: number): Response {
  return Response.json(body, { status });
}

// Generic proxy for client components: allowlisted contract paths only, Bearer added from the cookie.
async function forward(req: NextRequest, ctx: Ctx): Promise<Response> {
  const denied = rejectCrossOrigin(req);
  if (denied) return denied;

  const { path } = await ctx.params;
  const pathname = `/${path.join('/')}`;
  if (!isAllowedPath(req.method, pathname)) {
    return json({ error: { code: 'not_found', message: 'Not found' } }, 404);
  }

  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return json({ error: { code: 'unauthorized', message: 'Sign in first' } }, 401);

  const headers = new Headers({ authorization: `Bearer ${token}`, ...clientIpHeaders(req) });
  const contentType = req.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);
  const body = req.method === 'GET' ? undefined : await req.text();

  const upstream = await fetchRust(`/v1${pathname}${req.nextUrl.search}`, { method: req.method, headers, body });
  return relay(upstream);
}

export { forward as GET, forward as POST, forward as PUT, forward as DELETE };
