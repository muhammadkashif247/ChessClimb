'use client';

import { useEffect, useRef } from 'react';
import { kickAnalysis, useAnalysisRunner } from './analysis';
import { syncIfStale, useSyncProgress } from './sync';

// Mounted once in the app layout: runs analysis while any app page is open, and starts a sync when stale.
export function RunnerMount() {
  useAnalysisRunner();
  const { running } = useSyncProgress();
  const wasRunning = useRef(false);

  useEffect(() => {
    void syncIfStale();
  }, []);

  // A finished sync may have queued new games for analysis.
  useEffect(() => {
    if (wasRunning.current && !running) kickAnalysis();
    wasRunning.current = running;
  }, [running]);

  return null;
}
