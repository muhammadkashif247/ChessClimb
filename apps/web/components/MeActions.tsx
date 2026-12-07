'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { readApiError } from '@/lib/http';
import type { User } from '@/lib/types';

// Cache name from public/sw.js (CACHE). Keep in sync with the service worker.
const SW_CACHE = 'cc-v1';
// Prefix for every localStorage key the app owns, so sign-out can clear them all.
const LOCAL_KEY_PREFIX = 'cc:';

// Drops the service-worker cache and app localStorage keys so a shared device keeps nothing after sign-out.
async function clearLocalData(): Promise<void> {
  if ('caches' in window) await caches.delete(SW_CACHE);
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(LOCAL_KEY_PREFIX)) localStorage.removeItem(key);
  }
}

export function MeActions({ user }: { user: User }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<Response>, onOk: () => Promise<void> | void) {
    setBusy(true);
    setMessage(null);
    const res = await action();
    if (!res.ok) {
      setMessage((await readApiError(res)).message);
      setBusy(false);
      return;
    }
    await onOk();
  }

  const syncNow = () =>
    run(
      () => fetch('/api/sync', { method: 'POST' }),
      () => {
        setBusy(false);
        setMessage('Sync queued. Refresh this page in a minute to see progress.');
      },
    );

  // The BFF clears the cookie even when the server call fails, so local data is cleared either way.
  const logout = async () => {
    setBusy(true);
    setMessage(null);
    const res = await fetch('/api/auth/logout', { method: 'POST' }).catch(() => null);
    await clearLocalData();
    if (res?.ok) {
      router.replace('/login');
      return;
    }
    setMessage('Logged out on this device. The server could not confirm the sign-out.');
    setBusy(false);
  };

  const deleteAccount = () =>
    run(
      () => fetch('/api/me', { method: 'DELETE' }),
      async () => {
        // The user row is gone, so this only clears the cookie and local cache.
        await fetch('/api/auth/logout', { method: 'POST' });
        await clearLocalData();
        router.replace('/');
      },
    );

  const { sync_state: sync } = user;

  return (
    <>
      <section className="card flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{user.username}</h2>
        <p className="text-subtle">
          Rapid rating: {user.game_rating ?? 'not known yet'}
          {user.puzzle_rating !== null && ` · Puzzle rating: ${user.puzzle_rating}`}
        </p>
        <p className="text-subtle">
          Last synced: {user.last_synced_at ? new Date(user.last_synced_at).toLocaleString() : 'never'}
          {sync.status === 'syncing' && ' (syncing now)'}
        </p>
      </section>

      <div className="flex flex-col gap-3">
        <button type="button" className="btn btn-primary w-fit" disabled={busy} onClick={syncNow}>
          Sync now
        </button>
        <button type="button" className="btn w-fit" disabled={busy} onClick={logout}>
          Log out
        </button>
        <button
          type="button"
          className="btn w-fit border-danger text-danger"
          disabled={busy}
          onClick={() => dialog.current?.showModal()}
        >
          Delete account
        </button>
      </div>

      <p role="status" aria-live="polite" className="text-subtle">
        {message}
      </p>

      <dialog
        ref={dialog}
        aria-labelledby="delete-title"
        className="card max-w-md backdrop:bg-black/60 text-ink"
      >
        <h2 id="delete-title" className="text-lg font-bold">
          Delete your account?
        </h2>
        <p className="mt-2 text-subtle">
          This removes your games, analysis, goals and progress. It cannot be undone.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" className="btn" onClick={() => dialog.current?.close()}>
            Keep my account
          </button>
          <button
            type="button"
            className="btn border-danger bg-danger text-canvas"
            disabled={busy}
            onClick={() => {
              dialog.current?.close();
              deleteAccount();
            }}
          >
            Delete everything
          </button>
        </div>
      </dialog>
    </>
  );
}
