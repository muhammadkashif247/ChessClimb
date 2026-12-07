import { ApiError } from './api';

// Server-only helper. A 404 (no ladder yet, insights not ready) becomes null so the page shows an
// empty state. Every other error, including the redirect that api() throws on 401, still propagates.
export async function loadOrNull<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}
