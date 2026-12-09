'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, useSyncExternalStore } from 'react';
import { SyncNowButton } from '@/app/(app)/today/SyncNowButton';
import { clientApi } from '@/lib/client-api';
import { clearAiData, clearLocalData } from '@/lib/local-data';
import type { User } from '@/lib/types';

const subscribeNone = () => () => {};

export function MeActions({ user }: { user: User }) {
  const router = useRouter();
  // Local time is only known in the browser: the server renders an empty slot, then the client fills it in.
  const lastSynced = useSyncExternalStore(
    subscribeNone,
    () => (user.last_synced_at ? new Date(user.last_synced_at).toLocaleString() : 'never'),
    () => (user.last_synced_at ? '' : 'never'),
  );
  const dialog = useRef<HTMLDialogElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<unknown>, onOk: () => Promise<void> | void) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Something went wrong.');
      setBusy(false);
      return;
    }
    await onOk();
  }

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

  const deleteAccount = () =>
    run(
      () => clientApi('/me', { method: 'DELETE' }),
      async () => {
        // The user row is gone, so this only clears the cookie and local cache.
        await fetch('/api/auth/logout', { method: 'POST' });
        await clearLocalData();
        clearAiData({ keepKey: false });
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
          {user.puzzle_rating !== null && ` · Your puzzle score: ${user.puzzle_rating}`}
        </p>
        <p className="text-subtle">
          Last synced: {lastSynced}
          {sync.status === 'syncing' && ' (syncing now)'}
        </p>
      </section>

      <div className="flex flex-col gap-3">
        <SyncNowButton />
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
