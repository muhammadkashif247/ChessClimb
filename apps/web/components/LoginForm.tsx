'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { readApiError } from '@/lib/http';
import { saveVerification } from '@/lib/verification';
import type { AuthStartResponse } from '@/lib/types';

export function LoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch('/api/auth/start', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: username.trim() }),
    });
    if (!res.ok) {
      const err = await readApiError(res);
      setError(
        err.code === 'unknown_user'
          ? 'We could not find a chess.com player with that name. Check the spelling.'
          : err.message,
      );
      setBusy(false);
      return;
    }
    const data = (await res.json()) as AuthStartResponse;
    saveVerification(data);
    router.push(`/verify?vid=${encodeURIComponent(data.verification_id)}`);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <label htmlFor="username" className="font-extrabold">
        chess.com username
      </label>
      <input
        id="username"
        name="username"
        type="text"
        required
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        className="min-h-12 rounded-md border-2 border-line-strong bg-surface px-3 text-lg text-ink"
      />
      {error && (
        <p role="alert" className="font-bold text-danger">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary" disabled={busy || !username.trim()}>
        {busy ? 'Checking…' : 'Continue'}
      </button>
    </form>
  );
}
