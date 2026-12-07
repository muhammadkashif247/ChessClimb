import { relay, rustUrl } from '@/lib/upstream';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  try {
    const upstream = await fetch(rustUrl('/healthz'), { cache: 'no-store' });
    return relay(upstream);
  } catch {
    return Response.json({ ok: false, db: false, engine: false }, { status: 503 });
  }
}
