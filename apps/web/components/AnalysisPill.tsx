'use client';

import { useAnalysisProgress } from '@/lib/runner/analysis';

// "Analysing 37/100" while the latest games are still queued for deep analysis. Hidden otherwise.
export function AnalysisPill() {
  const { deepDone, deepTotal, deepRemaining } = useAnalysisProgress();
  if (deepRemaining <= 0 || deepTotal === null) return null;
  return (
    <p role="status" className="rounded-full border border-line bg-surface px-3 py-1 text-sm font-semibold tabular-nums">
      {`Analysing ${deepDone}/${deepTotal}`}
    </p>
  );
}
