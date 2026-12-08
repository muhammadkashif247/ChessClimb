// Base URL of the Rust API. Only server code (route handlers, server components) may use it.
export function rustUrl(path: string): string {
  const base = process.env.RUST_API_URL ?? 'http://localhost:8080';
  return `${base}${path}`;
}

// The real client IP for the Rust rate limiter (/v1/auth/*), spec 09. Vercel overwrites x-real-ip and
// x-forwarded-for on inbound requests, so those are trusted. cf-connecting-ip is never read: a client can send it.
// Sent as x-client-ip because Vercel rewrites x-forwarded-for on the API project's side.
const IP_SHAPE = /^[0-9a-fA-F:.]{2,45}$/;

export function clientIpHeaders(req: Request): Record<string, string> {
  const real = req.headers.get('x-real-ip')?.trim() ?? '';
  const hop = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '';
  const ip = [real, hop].find((v) => IP_SHAPE.test(v));
  return ip ? { 'x-client-ip': ip } : {};
}

// Re-emit an upstream response to the browser, keeping status, body and content type.
export function relay(res: Response): Response {
  return new Response(res.body, {
    status: res.status,
    headers: { 'content-type': res.headers.get('content-type') ?? 'application/json' },
  });
}

// Adds `X-Api-Secret` from this server's env (spec 09). Read at call time, never NEXT_PUBLIC.
export function withApiSecret(headers?: HeadersInit): Headers {
  const out = new Headers(headers);
  const secret = process.env.API_SHARED_SECRET;
  if (secret) out.set('x-api-secret', secret);
  return out;
}

// Calls the Rust API. If it is unreachable, answers 503 with a contract-shaped error instead of throwing.
export async function fetchRust(path: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(rustUrl(path), { ...init, headers: withApiSecret(init.headers), cache: 'no-store' });
  } catch {
    return Response.json(
      { error: { code: 'upstream_unavailable', message: 'The ChessClimb server is not reachable.' } },
      { status: 503 },
    );
  }
}
