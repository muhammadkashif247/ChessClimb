'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui';

export type PromptEvent = Event & { prompt: () => Promise<unknown> };

const DISMISSED_KEY = 'cc:install:dismissed';

// The browser offers the install prompt once, so it is kept here for every page to use.
let offered: PromptEvent | null = null;
const listeners = new Set<() => void>();

function setOffered(next: PromptEvent | null) {
  offered = next;
  listeners.forEach((notify) => notify());
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    setOffered(e as PromptEvent);
  });
  window.addEventListener('appinstalled', () => setOffered(null));
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

// The install prompt when the browser has offered one and the app is not installed yet, else null.
export function useInstallPrompt(): PromptEvent | null {
  return useSyncExternalStore(
    subscribe,
    () => offered,
    () => null,
  );
}

// Shows the browser's install dialog. The offer is used up, so the install buttons hide.
export async function runInstallPrompt(prompt: PromptEvent): Promise<void> {
  setOffered(null);
  await prompt.prompt();
}

// A small floating button until the user installs the app or dismisses it with "×".
export function InstallButton() {
  const prompt = useInstallPrompt();
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    setDismissed(localStorage.getItem(DISMISSED_KEY) === '1');
  }, []);

  if (!prompt || dismissed) return null;

  return (
    <div className="fixed top-3 right-3 z-50 flex items-center gap-1 shadow-lg">
      <Button variant="primary" className="min-h-11" onClick={() => void runInstallPrompt(prompt)}>
        Install app
      </Button>
      <Button
        aria-label="Hide the install button"
        className="min-h-11 px-3"
        onClick={() => {
          localStorage.setItem(DISMISSED_KEY, '1');
          setDismissed(true);
        }}
      >
        ×
      </Button>
    </div>
  );
}
