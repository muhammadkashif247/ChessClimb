// Cache name from public/sw.js (CACHE). Keep in sync with the service worker.
const SW_CACHE = 'cc-v1';
// Prefix for every localStorage key the app owns, so sign-out and session expiry can clear them all.
const LOCAL_KEY_PREFIX = 'cc:';

// Drops the service-worker cache and app localStorage keys so a shared device keeps nothing after sign-out.
export async function clearLocalData(): Promise<void> {
  if ('caches' in window) await caches.delete(SW_CACHE);
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(LOCAL_KEY_PREFIX)) localStorage.removeItem(key);
  }
}
