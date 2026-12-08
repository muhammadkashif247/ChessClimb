import type { NextConfig } from 'next';

// The AI test override is allowed in connect-src only in the test build (spec 09).
function testAiOrigins(): string[] {
  const override = process.env.NEXT_PUBLIC_AI_BASE_URL_OVERRIDE;
  if (process.env.NEXT_PUBLIC_APP_ENV !== 'test' || !override) return [];
  return [new URL(override).origin];
}

// Next dev serves eval-based source maps and HMR, which need 'unsafe-eval'. Production does not.
const devEval = process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : '';

const csp = [
  "default-src 'self'",
  "object-src 'none'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${devEval}`,
  "worker-src 'self'",
  ['connect-src', "'self'", 'https://api.groq.com', 'https://openrouter.ai', ...testAiOrigins()].join(' '),
  "img-src 'self' data: https://images.chesscomfiles.com",
  "style-src 'self' 'unsafe-inline'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

const nextConfig: NextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
