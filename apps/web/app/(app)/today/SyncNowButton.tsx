'use client';

import { useState } from 'react';
import { readApiError } from '@/lib/http';

export function SyncNowButton() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function syncNow() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch('/api/sync', { method: 'POST' });
      setMessage(res.ok ? 'Sync queued. Refresh in a minute to see new games.' : (await readApiError(res)).message);
    } catch {
      setMessage('Could not reach the server. Try again.');
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-2">
      <button type="button" className="btn btn-primary w-fit" disabled={busy} onClick={syncNow}>
        {busy ? 'Queuing…' : 'Sync now'}
      </button>
      <p role="status" aria-live="polite" className="text-subtle">
        {message}
      </p>
    </div>
  );
}
