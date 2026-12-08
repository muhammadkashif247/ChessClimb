'use client';

import { useEffect, useRef } from 'react';
import { kickAnalysis, useAnalysisRunner } from './analysis';
import { syncIfStale, useSyncProgress } from './sync';

// Mounted once in the app layout: runs analysis while any app page is open, and starts a sync when stale.
export function RunnerMount() {
  useAnalysisRunner();
  const { state } = useSyncProgress();
  const gamesTotal = state?.games_total ?? null;
  const lastGames = useRef<number | null>(null);

  useEffect(() => {
    void syncIfStale();
  }, []);

  // Every sync step that stored games may have queued new ones, so analysis overlaps the download.
  useEffect(() => {
    if (gamesTotal === null) return;
    if (lastGames.current !== null && gamesTotal > lastGames.current) kickAnalysis();
    lastGames.current = gamesTotal;
  }, [gamesTotal]);

  return null;
}
