import { CACHE_INDEX_KEY, CACHE_PREFIX } from './ai/cache';
import { CHAT_KEY } from './ai/chat-history';
import { NOTE_PREFIX } from './ai/note';
import { SETTINGS_KEY } from './ai/settings';

// Cache name from public/sw.js (CACHE). Keep in sync with the service worker.
const SW_CACHE = 'cc-v2';
// Prefix for every localStorage key the app owns, so sign-out and session expiry can clear them all.
const LOCAL_KEY_PREFIX = 'cc:';

// Drops the service-worker cache and app localStorage keys so a shared device keeps nothing after sign-out.
// The 401 path uses this too, and it never touches the `ccai:` AI keys (spec 09).
export async function clearLocalData(): Promise<void> {
  if ('caches' in window) await caches.delete(SW_CACHE);
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(LOCAL_KEY_PREFIX)) localStorage.removeItem(key);
  }
  // Live reviews cached for this tab (lib/review/review-cache.ts).
  for (const key of Object.keys(sessionStorage)) {
    if (key.startsWith(LOCAL_KEY_PREFIX)) sessionStorage.removeItem(key);
  }
}

// Explicit sign-out and delete-account only. Removes the AI chat and the explanation and note caches; the BYOK
// key (`ccai:settings`) stays unless `keepKey` is false (delete-account).
export function clearAiData({ keepKey }: { keepKey: boolean }): void {
  for (const key of Object.keys(localStorage)) {
    const aiCache = key === CACHE_INDEX_KEY || key.startsWith(CACHE_PREFIX) || key.startsWith(NOTE_PREFIX);
    if (key === CHAT_KEY || aiCache || (!keepKey && key === SETTINGS_KEY)) localStorage.removeItem(key);
  }
}
