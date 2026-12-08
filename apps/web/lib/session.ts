export const SESSION_COOKIE = 'cc_session';

// The cookie outlives the server session on purpose: the API slides the session (auth/extractor.rs),
// so the row, not the cookie, decides when a user is signed out.
const ONE_YEAR_S = 60 * 60 * 24 * 365;

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: ONE_YEAR_S,
  };
}
