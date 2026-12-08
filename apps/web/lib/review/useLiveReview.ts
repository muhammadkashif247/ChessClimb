'use client';

import { useEffect, useState } from 'react';
import { getEngine } from '@/lib/engine/engine';
import { beginReview } from './active';
import { runReview } from './run-review';
import type { ReviewState } from './types';

// Loads and analyses one game in this tab. The caller keys the component by game id, so the id never changes.
export function useLiveReview(gameId: string): { state: ReviewState; retry: () => void } {
  const [state, setState] = useState<ReviewState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const endReview = beginReview();
    runReview(gameId, {
      engine: getEngine(),
      report: (next) => {
        if (!cancelled) setState(next);
      },
      cancelled: () => cancelled,
    })
      .catch(() => {
        if (!cancelled) setState({ status: 'error', reason: 'other' });
      })
      .finally(endReview);
    return () => {
      cancelled = true;
    };
  }, [gameId, attempt]);

  const retry = () => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  };
  return { state, retry };
}
