'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { readApiError } from '@/lib/http';
import type { SyncStatusResponse } from '@/lib/types';

const POLL_MS = 2000;

export function OnboardingProgress() {
  const router = useRouter();
  const [status, setStatus] = useState<SyncStatusResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function poll() {
      try {
        const res = await fetch('/api/sync/status', { cache: 'no-store' });
        if (res.status === 401) {
          router.replace('/login');
          return;
        }
        if (!res.ok) throw new Error((await readApiError(res)).message);
        const data = (await res.json()) as SyncStatusResponse;
        if (cancelled) return;
        setStatus(data);
        setError(null);
        const syncDone = data.sync_state.status === 'done' || data.sync_state.status === 'error';
        if (syncDone && data.analysis.done >= data.analysis.total) return; // nothing left to watch
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load progress.');
      }
      if (!cancelled) timer = setTimeout(poll, POLL_MS);
    }

    poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [router]);

  if (!status) {
    return <p className="text-subtle">{error ?? 'Starting your import…'}</p>;
  }

  const { sync_state: sync, analysis } = status;
  const canContinue = sync.status === 'done' || analysis.total === 0;

  return (
    <div className="card flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <p className="font-semibold">
          {sync.status === 'done'
            ? `Downloaded ${sync.games_total} games`
            : sync.months_total > 0
              ? `Downloading: month ${sync.months_done} of ${sync.months_total}, ${sync.games_total} games`
              : 'Finding your games…'}
        </p>
        <progress
          className="h-3 w-full"
          aria-label="Download progress"
          max={Math.max(sync.months_total, 1)}
          value={sync.months_done}
        />
      </div>

      <div className="flex flex-col gap-2">
        <p className="font-semibold">
          {analysis.total > 0
            ? `Analysed ${analysis.done}/${analysis.total}`
            : 'Analysis starts once your games are downloaded.'}
        </p>
        <progress
          className="h-3 w-full"
          aria-label="Analysis progress"
          max={Math.max(analysis.total, 1)}
          value={analysis.done}
        />
      </div>

      {sync.status === 'error' && (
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
