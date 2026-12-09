'use client';

import { useCallback, useState } from 'react';
import { clientApi } from '@/lib/client-api';
import { queueAttempt } from '@/lib/offline';
import type { Puzzle, PuzzleAttemptResponse } from '@/lib/types';
import type { AttemptView } from './PuzzleStatus';

// Posts a finished attempt, or queues it when the server cannot be reached. Owns the result shown on the status card.
export function useAttemptRecord(userId: string | null, onRating: (rating: number) => void) {
  const [result, setResult] = useState<AttemptView | null>(null);

  const record = useCallback(
    async (p: Puzzle, solved: boolean, ms: number) => {
      setResult({ solved, state: 'saving', delta: null });
      try {
        const res = await clientApi<PuzzleAttemptResponse>(`/puzzles/${encodeURIComponent(p.id)}/attempt`, {
          method: 'POST',
          body: { solved, ms },
        });
        onRating(res.puzzle_rating);
        setResult({ solved, state: 'saved', delta: res.delta });
      } catch {
        if (userId) {
          queueAttempt(userId, { puzzle_id: p.id, solved, ms, at: new Date().toISOString() });
          setResult({ solved, state: 'queued', delta: null });
        } else {
          // No user is known yet, so the attempt cannot be owned by anyone. Say so instead of queueing it.
          setResult({ solved, state: 'failed', delta: null });
        }
      }
    },
    [userId, onRating],
  );

  return { result, setResult, record };
}
