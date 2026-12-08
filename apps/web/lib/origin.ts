// BFF CSRF guard: a non-GET request whose Origin host differs from the request host is refused.
// A missing Origin passes (same-site form posts and non-browser callers); "null" or junk fails.
// The request host comes from the Host header: req.url carries the bind address under `next start`.
export function isCrossOriginRequest(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (origin === null) return false;
  try {
    const host = req.headers.get('host') ?? new URL(req.url).host;
    return new URL(origin).host !== host;
  } catch {
    return true;
  }
}

export function rejectCrossOrigin(req: Request): Response | null {
  if (req.method === 'GET' || !isCrossOriginRequest(req)) return null;
  return Response.json(
    { error: { code: 'bad_origin', message: 'Cross-site request refused' } },
    { status: 403 },
  );
}
