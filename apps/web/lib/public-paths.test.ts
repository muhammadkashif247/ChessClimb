import { describe, expect, it } from 'vitest';
import { isPublicPath } from './public-paths';

describe('isPublicPath', () => {
  it.each([
    '/',
    '/login',
    '/verify',
    '/offline',
    '/licenses',
    '/how-it-works',
    '/manifest.webmanifest',
    '/icons/192',
    '/icons/maskable',
    '/sw.js',
    '/_next/static/chunks/main.js',
    '/api/auth/start',
    '/api/auth/verify',
    '/api/healthz',
  ])('treats %s as public', (path) => {
    expect(isPublicPath(path)).toBe(true);
  });

  it.each(['/today', '/me', '/onboarding', '/api/me', '/api/puzzles/batch', '/api/authx', '/login/extra', '/licenses/x'])(
    'treats %s as protected',
    (path) => {
      expect(isPublicPath(path)).toBe(false);
    },
  );
});
