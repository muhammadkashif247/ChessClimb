// Explanation and debrief cache in localStorage: `ccai:cache:<sha256(kind + canonical facts)>`,
// at most 200 entries; the oldest is dropped first. Index lives under `ccai:cache-index`.
// The index and the stored keys must agree: entries missing from storage are dropped when read.

export const CACHE_PREFIX = 'ccai:cache:';
export const CACHE_INDEX_KEY = 'ccai:cache-index';
export const CACHE_MAX = 200;

/** JSON with object keys sorted at every depth, so equal facts always give equal text. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

export async function cacheKey(kind: string, facts: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(kind + canonicalJson(facts));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  return CACHE_PREFIX + hex;
}

/** The index without entries whose stored value has gone (cleared, evicted, or never written). */
function readIndex(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(CACHE_INDEX_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (k): k is string => typeof k === 'string' && window.localStorage.getItem(k) !== null,
    );
  } catch {
    return [];
  }
}

function writeIndex(index: string[]): void {
  window.localStorage.setItem(CACHE_INDEX_KEY, JSON.stringify(index));
}

/** Removes the oldest entry from storage and from `index` (mutated). */
function dropOldest(index: string[]): void {
  const oldest = index.shift();
  if (oldest) window.localStorage.removeItem(oldest);
}

function trySet(key: string, body: string): boolean {
  try {
    window.localStorage.setItem(key, body);
    return true;
  } catch {
    return false;
  }
}

export function cacheGet<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as T);
  } catch {
    return null;
  }
}

/**
 * Stores `value` under `key` and evicts the oldest entries past `CACHE_MAX`. On a storage quota error it
 * evicts half the cache and retries once; if that still fails, the value is not cached. Storage errors
 * are never thrown: the cache is an optimisation.
 */
export function cachePut(key: string, value: unknown): void {
  try {
    const body = JSON.stringify(value);
    const index = readIndex().filter((k) => k !== key);
    while (index.length >= CACHE_MAX) dropOldest(index);
    if (!trySet(key, body)) {
      for (let n = Math.ceil(index.length / 2); n > 0 && index.length > 0; n--) dropOldest(index);
      if (!trySet(key, body)) {
        writeIndex(index);
        return;
      }
    }
    index.push(key);
    try {
      writeIndex(index);
    } catch {
      // Index not saved: remove the value so it is not left behind without an index entry.
      window.localStorage.removeItem(key);
    }
  } catch {
    // Unexpected storage failure: skip caching.
  }
}
