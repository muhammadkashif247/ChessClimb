'use client';

import { useEffect } from 'react';
import type { AnalysisProgress } from '@/lib/runner/analysis';
import { useAnalysisProgress } from '@/lib/runner/analysis';
import { useSyncProgress } from '@/lib/runner/sync';

// True while closing the tab would interrupt work: a download, or a drain that is running with games left
// and not paused by the user. Idle analysis (nothing running) has nothing to interrupt.
export function closeGuardActive(
  sync: { running: boolean },
  analysis: Pick<AnalysisProgress, 'running' | 'deepRemaining' | 'paused'>,
): boolean {
  return sync.running || (analysis.running && analysis.deepRemaining > 0 && analysis.paused !== 'user');
}

// Asks the browser to confirm before the tab closes while work is running (spec 15 §3).
// The browser writes the wording; the panel explains it.
export function useCloseGuard(): void {
  const sync = useSyncProgress();
  const analysis = useAnalysisProgress();
  const active = closeGuardActive(sync, analysis);

  useEffect(() => {
    if (!active) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [active]);
}
