import type { AuthStartResponse } from './types';

// /auth/start returns the code once, so /login keeps it for /verify in this browser tab.
const KEY = 'cc_verification';

export function saveVerification(v: AuthStartResponse): void {
  sessionStorage.setItem(KEY, JSON.stringify(v));
}

export function loadVerification(verificationId: string): AuthStartResponse | null {
  const raw = sessionStorage.getItem(KEY);
  if (!raw) return null;
  const v = JSON.parse(raw) as AuthStartResponse;
  return v.verification_id === verificationId ? v : null;
}
