const PUBLIC_EXACT = new Set([
  '/',
  '/login',
  '/verify',
  '/offline',
  '/licenses',
  '/how-it-works',
  '/manifest.webmanifest',
  '/sw.js',
  '/api/healthz',
]);

const PUBLIC_PREFIXES = ['/icons/', '/_next/', '/api/auth/'];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_EXACT.has(pathname) || PUBLIC_PREFIXES.some((p) => pathname.startsWith(p));
}
