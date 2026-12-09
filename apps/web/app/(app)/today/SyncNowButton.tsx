'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui';
import { runSync, useSyncProgress } from '@/lib/runner/sync';

// Primary by default. The ghost variant is the quiet option beside a primary action.
export function SyncNowButton({ variant = 'primary' }: { variant?: 'primary' | 'ghost' }) {
  const router = useRouter();
  const { running, state, error } = useSyncProgress();
  const [finished, setFinished] = useState(false);
  const wasRunning = useRef(false);

  // When a round ends here, reload the server-rendered data so the page shows the new games.
  useEffect(() => {
    if (wasRunning.current && !running) {
      if (!error) setFinished(true);
      router.refresh();
    }
    wasRunning.current = running;
  }, [running, error, router]);

  let message: string | null = null;
  if (running) {
    message =
      state && state.months_total > 0
        ? `Syncing: month ${state.months_done} of ${state.months_total}, ${state.games_total} games`
        : 'Syncing your games…';
  } else if (error) {
    message = error;
  } else if (finished && state) {
    message = `Synced ${state.games_total} games.`;
  }

  function syncNow() {
    setFinished(false);
    void runSync({ start: true });
  }

  return (
    <div className="flex flex-col gap-2">
      <div>
        <Button
          variant={variant}
          className={variant === 'ghost' ? '-ml-4' : undefined}
          disabled={running}
          onClick={syncNow}
        >
          {running ? 'Syncing…' : 'Sync now'}
        </Button>
      </div>
      <p role="status" aria-live="polite" className="text-sm text-subtle">
        {message}
      </p>
    </div>
  );
}
