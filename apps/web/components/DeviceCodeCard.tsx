'use client';

import { useState } from 'react';
import { Button, ListRow, Notice } from '@/components/ui';
import { clientApi } from '@/lib/client-api';
import type { DeviceCodeResponse } from '@/lib/types';

// Settings row: makes a one-time code that signs in another device (POST /auth/device-code via the BFF).
export function DeviceCodeCard() {
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function makeCode() {
    setBusy(true);
    setError(null);
    try {
      const res = await clientApi<DeviceCodeResponse>('/auth/device-code', { method: 'POST' });
      setCode(res.code);
    } catch {
      setError('Could not make a code. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <ListRow
        title="Sign in on another device"
        meta="Make a code here, then type it on the sign-in page of the other device under “Have a code from another device?”"
      />
      <div aria-live="polite" className="flex w-full flex-col gap-3">
        {code && (
          <>
            <p className="rounded-md bg-surface-3 px-3 py-4 text-center font-mono text-4xl font-semibold tracking-widest">
              {code}
            </p>
            <p className="text-sm text-subtle">Valid for 10 minutes. Each code works once.</p>
          </>
        )}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <Button disabled={busy} onClick={makeCode}>
        {busy ? 'Making a code…' : code ? 'Make a new code' : 'Make a code'}
      </Button>
    </div>
  );
}
