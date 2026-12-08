import { readApiError } from './http';
import { clearLocalData } from './local-data';

// Client-side call to the BFF (/api/*). Errors carry the contract code and HTTP status, and `url` when
// the server names one (the live review's chess.com 502).
export class ClientApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly url?: string,
  ) {
    super(message);
    this.name = 'ClientApiError';
  }
}

type Options = { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown };

// Throws on network failure (TypeError from fetch) and on any non-2xx response.
export async function clientApi<T>(path: string, options: Options = {}): Promise<T> {
  const { method = 'GET', body } = options;
  const res = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401) {
    // Session expired: drop this user's local data (queue, cache) before sending them to sign in again.
    await clearLocalData();
    window.location.assign('/login');
    throw new ClientApiError(401, 'unauthorized', 'Sign in again.');
  }
  if (!res.ok) {
    const err = await readApiError(res);
    throw new ClientApiError(res.status, err.code, err.message, err.url);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
