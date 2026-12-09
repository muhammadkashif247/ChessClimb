import { act } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { clientApi } from '@/lib/client-api';
import { runSync } from '@/lib/runner/sync';
import { SyncNowButton } from './SyncNowButton';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));

describe('hydration with a live store', () => {
  it('hydrates server markup when the sync store is already running, with no recoverable error', async () => {
    // Server markup is made while the store is idle (as on the server).
    const html = renderToString(<SyncNowButton />);
    expect(html).toContain('Sync now');

    // The browser then starts a round before the component hydrates.
    const never = () => new Promise<never>(() => {});
    void runSync({ start: true, deps: { api: never as unknown as typeof clientApi, sleep: never } });

    const container = document.createElement('div');
    container.innerHTML = html;
    document.body.appendChild(container);
    const onRecoverableError = vi.fn();
    await act(async () => {
      hydrateRoot(container, <SyncNowButton />, { onRecoverableError });
    });

    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Syncing');
    container.remove();
  });
});
