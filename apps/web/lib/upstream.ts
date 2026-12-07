// Base URL of the Rust API. Only server code (route handlers, server components) may use it.
export function rustUrl(path: string): string {
  const base = process.env.RUST_API_URL ?? 'http://localhost:8080';
  return `${base}${path}`;
}

// The real client IP for the Rust rate limiter (/v1/auth/*). Prefers cf-connecting-ip, else the first
// x-forwarded-for hop, else nothing. Only these two headers are ever forwarded, never other client headers.
const IP_SHAPE = /^[0-9a-fA-F:.]{2,45}$/;

export function clientIpHeaders(req: Request): Record<string, string> {
  const cf = req.headers.get('cf-connecting-ip')?.trim() ?? '';
  if (IP_SHAPE.test(cf)) return { 'cf-connecting-ip': cf, 'x-forwarded-for': cf };

  const hop = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '';
  if (IP_SHAPE.test(hop)) return { 'x-forwarded-for': hop };

  return {};
}

// Re-emit an upstream response to the browser, keeping status, body and content type.
export function relay(res: Response): Response {
  return new Response(res.body, {
    status: res.status,
    headers: { 'content-type': res.headers.get('content-type') ?? 'application/json' },
  });
}

// Calls the Rust API. If it is unreachable, answers 503 with a contract-shaped error instead of throwing.
export async function fetchRust(path: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(rustUrl(path), { ...init, cache: 'no-store' });
  } catch {
    return Response.json(
      { error: { code: 'upstream_unavailable', message: 'The ChessClimb server is not reachable.' } },
      { status: 503 },
    );
  }
}
