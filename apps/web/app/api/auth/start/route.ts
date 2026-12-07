import { clientIpHeaders, fetchRust, relay } from '@/lib/upstream';

export async function POST(req: Request): Promise<Response> {
  const upstream = await fetchRust('/v1/auth/start', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...clientIpHeaders(req) },
    body: await req.text(),
  });
  return relay(upstream);
}
