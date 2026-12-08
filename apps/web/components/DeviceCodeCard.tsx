'use client';

import { useState } from 'react';
import { clientApi } from '@/lib/client-api';
import type { DeviceCodeResponse } from '@/lib/types';

// Settings card: makes a one-time code that signs in another device (POST /auth/device-code via the BFF).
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
    <section aria-labelledby="device-code-title" className="card flex flex-col gap-3">
      <h2 id="device-code-title" className="text-h2">
        Sign in on another device
      </h2>
      <p className="text-subtle">
        Make a code here, then type it on the sign-in page of the other device under &quot;Have a code from
        another device?&quot;
      </p>
      <div aria-live="polite" className="flex flex-col gap-3">
        {code && (
          <>
            <p className="rounded-md bg-surface-3 px-3 py-4 text-center font-mono text-4xl font-extrabold tracking-widest">
              {code}
            </p>
            <p className="text-sm text-subtle">Valid for 10 minutes. Each code works once.</p>
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="font-bold text-danger">
          {error}
        </p>
      )}
      <button type="button" className="btn btn-primary w-fit" disabled={busy} onClick={makeCode}>
        {busy ? 'Making a code…' : code ? 'Make a new code' : 'Make a code'}
      </button>
    </section>
  );
}
