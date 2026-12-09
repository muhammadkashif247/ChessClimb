'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Button, Disclosure, Notice, PageHeader, Section } from '@/components/ui';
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
        <PageHeader title="This verification is gone" subtitle="It expired or was opened in a new tab. Start again with your username." />
        <Button href="/login" variant="primary" block>
          Start again
        </Button>
      </>
    );
  }

  const errorText = error ? (VERIFY_ERRORS[error.code] ?? error.message) : null;

  return (
    <>
      <PageHeader
        title="Prove it is your account"
        subtitle={
          <>
            Code expires at <ExpiresAt iso={verification.expires_at} />.
          </>
        }
      />

      <Section title="Your code">
        <code className="break-all rounded-md bg-surface-3 px-3 py-2 text-lg font-semibold">{verification.code}</code>
        <Button className="self-start" onClick={() => copyCode(verification.code)}>
          Copy code
        </Button>
        <p aria-live="polite" className="text-sm text-subtle">
          {copied ? 'Copied.' : ''}
        </p>
      </Section>

      <ol className="list-decimal space-y-2 pl-5">
        <li>
          Open{' '}
          <a href={PROFILE_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent underline">
            your chess.com profile settings
          </a>
          .
        </li>
        <li>Paste the code into the Location field and press Save.</li>
        <li>Come back here and press Verify.</li>
      </ol>

      <Disclosure summary="Why a code in your Location?">
        <ul className="list-disc space-y-2 pl-5 text-subtle">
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
      </Disclosure>

      {errorText && <Notice tone="error">{errorText}</Notice>}
      {error?.code === 'expired' ? (
        <Button href="/login" variant="primary" block>
          Start again
        </Button>
      ) : (
        <Button variant="primary" block disabled={busy} onClick={() => onVerify(verification)}>
          {busy ? 'Verifying…' : 'Verify'}
        </Button>
      )}
    </>
  );
}
