'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { readApiError } from '@/lib/http';
import { clearLocalData } from '@/lib/local-data';
import { loadVerification } from '@/lib/verification';
import type { AuthStartResponse } from '@/lib/types';

const PROFILE_URL = 'https://www.chess.com/settings/profile';

const VERIFY_ERRORS: Record<string, string> = {
  code_not_found:
    'We cannot see the code on your profile yet. Paste it into the Location field, press Save, then try again. chess.com can take a moment to show changes; wait a minute and press Verify again.',
  expired: 'This code has expired.',
};

const subscribeNone = () => () => {};

// Local time: empty on the server and first client render, filled in after hydration.
function ExpiresAt({ iso }: { iso: string }) {
  return useSyncExternalStore(subscribeNone, () => new Date(iso).toLocaleTimeString(), () => '');
}

export function VerifyForm() {
  const router = useRouter();
  const vid = useSearchParams().get('vid');
  // undefined = not checked yet (sessionStorage only exists in the browser).
  const [verification, setVerification] = useState<AuthStartResponse | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);

  useEffect(() => {
    setVerification(vid ? loadVerification(vid) : null);
  }, [vid]);

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  async function onVerify(v: AuthStartResponse) {
    setBusy(true);
    setError(null);
    const res = await fetch('/api/auth/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ verification_id: v.verification_id }),
    });
    if (!res.ok) {
      setError(await readApiError(res));
      setBusy(false);
      return;
    }
    // A new account must not see the previous account's cached pages or puzzles on this device.
    await clearLocalData();
    router.push('/onboarding');
  }

  if (verification === undefined) return <p className="text-subtle">Loading…</p>;

  if (verification === null) {
    return (
      <>
        <h1 className="text-h1">This verification is gone</h1>
        <p className="text-subtle">It expired or was opened in a new tab. Start again with your username.</p>
        <Link href="/login" className="btn btn-primary w-full">
          Start again
        </Link>
      </>
    );
  }

  const errorText = error ? (VERIFY_ERRORS[error.code] ?? error.message) : null;

  return (
    <>
      <h1 className="text-h1">Prove it is your account</h1>
      <p className="text-subtle">
        Code expires at <ExpiresAt iso={verification.expires_at} />.
      </p>

      <div className="card flex flex-col gap-3">
        <p className="text-sm text-subtle">Your code</p>
        <code className="rounded-md bg-surface-3 px-3 py-2 text-lg font-extrabold break-all">
          {verification.code}
        </code>
        <button type="button" className="btn" onClick={() => copyCode(verification.code)}>
          Copy code
        </button>
        <p aria-live="polite" className="text-sm text-subtle">
          {copied ? 'Copied.' : ''}
        </p>
      </div>

      <ol className="list-decimal space-y-2 pl-5">
        <li>
          Open{' '}
          <a href={PROFILE_URL} target="_blank" rel="noopener noreferrer" className="font-bold text-accent underline">
            your chess.com profile settings
          </a>
          .
        </li>
        <li>Paste the code into the Location field and press Save.</li>
        <li>Come back here and press Verify.</li>
      </ol>

      <details className="card">
        <summary className="min-h-11 cursor-pointer font-extrabold">Why a code in your Location?</summary>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-subtle">
          <li>
            It proves the chess.com account is yours without asking for your password. We only read your public
            chess.com profile, which anyone can see.
          </li>
          <li>You can clear the Location field once you&apos;re signed in.</li>
          <li>The code works for 30 minutes.</li>
          <li>
            chess.com can take a moment to show changes. If Verify says it can&apos;t see the code, wait a minute and
            press Verify again.
          </li>
        </ul>
      </details>

      {errorText && (
        <p role="alert" className="font-bold text-danger">
          {errorText}
        </p>
      )}
      {error?.code === 'expired' ? (
        <Link href="/login" className="btn btn-primary w-full">
          Start again
        </Link>
      ) : (
        <button
          type="button"
          className="btn btn-primary w-full"
          disabled={busy}
          onClick={() => onVerify(verification)}
        >
          {busy ? 'Verifying…' : 'Verify'}
        </button>
      )}
    </>
  );
}
