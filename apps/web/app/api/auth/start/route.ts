import { rejectCrossOrigin } from '@/lib/origin';
import { clientIpHeaders, fetchRust, relay } from '@/lib/upstream';

export async function POST(req: Request): Promise<Response> {
  const denied = rejectCrossOrigin(req);
  if (denied) return denied;
  const upstream = await fetchRust('/v1/auth/start', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...clientIpHeaders(req) },
    body: await req.text(),
  });
  return relay(upstream);
}
