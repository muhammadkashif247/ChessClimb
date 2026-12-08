'use client';

import { useEffect, useState } from 'react';
import { clientApi } from '@/lib/client-api';
import { flushQueue, readUserId, saveUserId } from '@/lib/offline';
import type { PuzzleBulkResponse, User } from '@/lib/types';

// Finds the owner of the offline attempt queue and sends queued attempts on load and when back online.
// Returns the user id, or null until it is known.
export function useAttemptSync(onRating: (rating: number) => void): string | null {
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    clientApi<User>('/me')
      .then((me) => {
        saveUserId(me.id);
        setUserId(me.id);
      })
      .catch(() => setUserId(readUserId()));
  }, []);

  useEffect(() => {
    if (!userId) return;
    const sync = () =>
      void flushQueue(userId, (items) =>
        clientApi<PuzzleBulkResponse>('/puzzles/attempts/bulk', { method: 'POST', body: { items } }),
      ).then((res) => {
        if (res) onRating(res.puzzle_rating);
      });
    sync();
    window.addEventListener('online', sync);
    return () => window.removeEventListener('online', sync);
  }, [userId, onRating]);

  return userId;
}
