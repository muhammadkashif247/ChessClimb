'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { isDeviceCode, normalizeDeviceCode } from '@/lib/device-code';
import { readApiError } from '@/lib/http';
import { clearLocalData } from '@/lib/local-data';

const REDEEM_ERRORS: Record<string, string> = {
  invalid_device_code: 'That code is wrong, expired or already used. Make a new one on your signed-in device.',
  rate_limited: 'Too many tries. Wait a minute and try again.',
};

// Signs this browser in with a code made on another device. On success it goes where verify goes.
export function DeviceCodeLogin() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const normalized = normalizeDeviceCode(code);
    if (!isDeviceCode(normalized)) {
      setError('Codes have 8 letters or numbers, like ABCD-2345.');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await fetch('/api/auth/device-code/redeem', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: normalized }),
    });
    if (!res.ok) {
      const err = await readApiError(res);
      setError(REDEEM_ERRORS[err.code] ?? err.message);
      setBusy(false);
      return;
    }
    // Same as verify: a new session on this device starts without the previous account's cached data.
    await clearLocalData();
    router.push('/onboarding');
  }

  if (!open) {
    return (
      <button
        type="button"
        className="btn w-full"
        aria-expanded={false}
        aria-controls="device-code-form"
        onClick={() => setOpen(true)}
      >
        Have a code from another device?
      </button>
    );
  }

  return (
    <form id="device-code-form" onSubmit={onSubmit} className="flex flex-col gap-4">
      <label htmlFor="device-code" className="font-extrabold">
        Code from your other device
      </label>
      <input
        id="device-code"
        name="device-code"
        type="text"
        required
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        placeholder="ABCD-2345"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        className="min-h-12 rounded-md border-2 border-line-strong bg-surface px-3 font-mono text-lg tracking-widest text-ink"
      />
      {error && (
        <p role="alert" className="font-bold text-danger">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary w-full" disabled={busy}>
        {busy ? 'Signing in…' : 'Sign in with code'}
      </button>
    </form>
  );
}
