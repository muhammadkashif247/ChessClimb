'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, useSyncExternalStore } from 'react';
import { SyncNowButton } from '@/app/(app)/today/SyncNowButton';
import { Button, Section } from '@/components/ui';
import { clientApi } from '@/lib/client-api';
import { clearAiData, clearLocalData } from '@/lib/local-data';
import type { User } from '@/lib/types';

const subscribeNone = () => () => {};

// The Account section of More: name, rating, last sync, Sync now and Log out.
export function MeActions({ user }: { user: User }) {
  const router = useRouter();
  // Local time is only known in the browser: the server renders an empty slot, then the client fills it in.
  const lastSynced = useSyncExternalStore(
    subscribeNone,
    () => (user.last_synced_at ? new Date(user.last_synced_at).toLocaleString() : 'never'),
    () => (user.last_synced_at ? '' : 'never'),
  );
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // The BFF clears the cookie even when the server call fails, so local data is cleared either way.
  const logout = async () => {
    setBusy(true);
    setMessage(null);
    const res = await fetch('/api/auth/logout', { method: 'POST' }).catch(() => null);
    await clearLocalData();
    clearAiData({ keepKey: true });
    if (res?.ok) {
      router.replace('/login');
      return;
    }
    setMessage('Logged out on this device. The server could not confirm the sign-out.');
    setBusy(false);
  };

  const { sync_state: sync } = user;

  return (
    <Section title="Account">
      <div className="flex flex-col gap-1">
        <p className="font-semibold text-ink">{user.username}</p>
        {/* Each rating is one unit that wraps whole: one line when it fits, otherwise one rating per line. */}
        <p className="flex flex-wrap gap-x-4 text-subtle">
          <span className="whitespace-nowrap">Rapid rating: {user.game_rating ?? 'not known yet'}</span>
          {user.puzzle_rating !== null && (
            <span className="whitespace-nowrap">Your puzzle score: {Math.round(user.puzzle_rating)}</span>
          )}
        </p>
        <p className="text-subtle">
          Last synced: {lastSynced}
          {sync.status === 'syncing' && ' (syncing now)'}
        </p>
      </div>
      <SyncNowButton />
      <div className="flex flex-wrap gap-3">
        <Button disabled={busy} onClick={logout}>
          Log out
        </Button>
      </div>
      <p role="status" aria-live="polite" className="text-subtle">
        {message}
      </p>
    </Section>
  );
}

// Delete account, with a confirm dialog. Rendered last in the Your data section.
export function DeleteAccount() {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function deleteAccount() {
    setBusy(true);
    setMessage(null);
    try {
      await clientApi('/me', { method: 'DELETE' });
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Something went wrong.');
      setBusy(false);
      return;
    }
    // The user row is gone, so this only clears the cookie and local cache.
    await fetch('/api/auth/logout', { method: 'POST' });
    await clearLocalData();
    clearAiData({ keepKey: false });
    router.replace('/');
  }

  return (
    <>
      <Button variant="danger" className="self-start" disabled={busy} onClick={() => dialog.current?.showModal()}>
        Delete account
      </Button>

      <p role="status" aria-live="polite" className="text-subtle">
        {message}
      </p>

      <dialog
        ref={dialog}
        aria-labelledby="delete-title"
        className="max-w-md rounded-lg border border-line bg-surface p-5 text-ink backdrop:bg-black/60"
      >
        <h2 id="delete-title" className="text-h2">
          Delete your account?
        </h2>
        <p className="mt-2 text-subtle">
          This removes your games, analysis, goals and progress. It cannot be undone.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button onClick={() => dialog.current?.close()}>Keep my account</Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={() => {
              dialog.current?.close();
              void deleteAccount();
            }}
          >
            Delete everything
          </Button>
        </div>
      </dialog>
    </>
  );
}
