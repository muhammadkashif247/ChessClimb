import { ImageResponse } from 'next/og';

const SIZES: Record<string, number> = { '192': 192, '512': 512, maskable: 512 };

// Maskable icons keep the monogram inside the central 80% safe zone.
export async function GET(_req: Request, ctx: { params: Promise<{ size: string }> }): Promise<Response> {
  const { size } = await ctx.params;
  const px = SIZES[size];
  if (!px) return new Response('Not found', { status: 404 });

  const fontSize = Math.round(px * (size === 'maskable' ? 0.36 : 0.5));
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#FFF8EE',
          color: '#15803D',
          fontSize,
          fontWeight: 900,
        }}
      >
        CC
      </div>
    ),
    { width: px, height: px, headers: { 'cache-control': 'public, max-age=86400' } },
  );
}
