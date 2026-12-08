'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AnalyserPanel } from '@/components/AnalyserPanel';
import { liveLine } from '@/components/analyser/format';
import { clientApi } from '@/lib/client-api';
import { useAnalysisProgress } from '@/lib/runner/analysis';
import { primeSync, runSync, useSyncProgress } from '@/lib/runner/sync';
import type { User } from '@/lib/types';

export function OnboardingProgress() {
  const sync = useSyncProgress();
  const analysis = useAnalysisProgress();
  const [analyserOpen, setAnalyserOpen] = useState(false);
  const state = sync.state;

  // Starts the first download when the account is idle, and resumes one left half-way.
  useEffect(() => {
    let cancelled = false;
    clientApi<User>('/me')
      .then((user) => {
        if (cancelled) return;
        primeSync(user.sync_state);
        if (user.sync_state.status === 'idle') void runSync({ start: true });
        else if (user.sync_state.status === 'syncing') void runSync();
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const syncDone = state?.status === 'done';
  // Same rule as before: continue once the download is done, or when there is nothing to analyse.
  const canContinue = syncDone || analysis.deepTotal === 0;

  const downloadLine = !state
    ? 'Starting your import…'
    : syncDone
      ? `Downloaded ${state.games_total} games`
      : state.months_total > 0
        ? `Downloading: month ${state.months_done} of ${state.months_total}, ${state.games_total} games`
        : 'Finding your games…';
  const analysisTotal = analysis.deepTotal ?? 0;

  return (
    <div className="card flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <p className="font-semibold">{downloadLine}</p>
        <progress
          className="h-3 w-full"
          aria-label="Download progress"
          max={Math.max(state?.months_total ?? 0, 1)}
          value={state?.months_done ?? 0}
        />
      </div>

      <div className="flex flex-col gap-2">
        <p className="font-semibold">
          {analysisTotal > 0
            ? `Analysed ${analysis.deepDone}/${analysisTotal}`
            : 'Analysis starts once your games are downloaded.'}
        </p>
        <progress
          className="h-3 w-full"
          aria-label="Analysis progress"
          max={Math.max(analysisTotal, 1)}
          value={analysis.deepDone}
        />
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-sm text-subtle">{liveLine(analysis) ?? 'Speed and time left appear once analysis starts.'}</p>
        <p className="text-sm text-subtle">
          Keep this tab open. Closing it pauses the analysis, and it continues next time you open ChessClimb.
        </p>
        <button type="button" className="btn w-fit" aria-haspopup="dialog" onClick={() => setAnalyserOpen(true)}>
          Open the analyser
        </button>
      </div>

      {analyserOpen && <AnalyserPanel onClose={() => setAnalyserOpen(false)} />}

      {sync.error && (
        <p role="alert" className="text-danger">
          The download hit a problem. You can continue and try Sync now later from Me.
        </p>
      )}

      {canContinue ? (
        <Link href="/today" className="btn btn-primary w-fit">
          Continue
        </Link>
      ) : (
        <button type="button" className="btn w-fit" disabled>
          Continue
        </button>
      )}
    </div>
  );
}
