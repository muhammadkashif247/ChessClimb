import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { SESSION_COOKIE } from './session';
import { fetchRust } from './upstream';
import type { ErrorBody } from './types';

// Carries the contract error code (e.g. `not_ready`) and the HTTP status.
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// Server-only: reads the session cookie, so importing it from a client component fails at build.
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const headers = new Headers(init.headers);
  if (token) headers.set('authorization', `Bearer ${token}`);
  if (init.body !== undefined && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }

  const res = await fetchRust(`/v1${path}`, { ...init, headers });
  if (res.status === 401) redirect('/login');
  if (!res.ok) {
    const err = await res
      .json()
      .then((b: ErrorBody) => b.error)
      .catch(() => undefined);
    throw new ApiError(res.status, err?.code ?? `http_${res.status}`, err?.message ?? res.statusText);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
