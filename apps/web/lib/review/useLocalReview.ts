'use client';

import { useEffect, useState } from 'react';
import { getEngine } from '@/lib/engine/engine';
import { beginReview } from './active';
import { analyseGame } from './run-review';
import type { LiveGame, ReviewState } from './types';

// Analyses a game that is already in hand (a local game), in this tab. Same flow as useLiveReview, minus the fetch.
// The caller keys the component by cacheKey, so the game and key never change under a mounted hook.
export function useLocalReview(game: LiveGame, cacheKey: string): { state: ReviewState; retry: () => void } {
  const [state, setState] = useState<ReviewState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const endReview = beginReview();
    analyseGame(game, cacheKey, {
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
  }, [game, cacheKey, attempt]);

  const retry = () => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  };
  return { state, retry };
}
