import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ChessClimb',
    short_name: 'ChessClimb',
    description: 'Free, ad-free chess training that climbs your rating one measured goal at a time.',
    start_url: '/today',
    display: 'standalone',
    background_color: '#111418',
    theme_color: '#111418',
    icons: [
      { src: '/icons/192', sizes: '192x192', type: 'image/png' },
      { src: '/icons/512', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
