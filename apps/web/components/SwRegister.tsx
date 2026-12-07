'use client';

import { useEffect } from 'react';

// Production only: the dev server's hot reloads would fight a cached service worker.
export function SwRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker
      .register('/sw.js')
      .catch((err: unknown) => console.error('Service worker registration failed', err));
  }, []);
  return null;
}
