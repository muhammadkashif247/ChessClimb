'use client';

import { useState } from 'react';
import { AnalyserPanel } from '@/components/AnalyserPanel';
import { pillLabel } from '@/components/analyser/format';
import { useCloseGuard } from '@/components/useCloseGuard';
import { useAnalysisProgress } from '@/lib/runner/analysis';
import { useSyncProgress } from '@/lib/runner/sync';

// "Downloading 12/24 months", "Analysing 37/100" or "Paused 37/100". Opens the analyser panel. Hidden when idle.
export function AnalysisPill() {
  const [open, setOpen] = useState(false);
  const sync = useSyncProgress();
  const analysis = useAnalysisProgress();
  useCloseGuard();

  const label = pillLabel(sync, analysis);
  return (
    <>
      {label !== null && (
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
          className="rounded-full border border-line bg-surface px-3 py-1 text-sm font-semibold tabular-nums hover:bg-surface-2"
        >
          {label}
        </button>
      )}
      {open && <AnalyserPanel onClose={() => setOpen(false)} />}
    </>
  );
}
