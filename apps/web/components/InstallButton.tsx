'use client';

import { useEffect, useState } from 'react';

type PromptEvent = Event & { prompt: () => Promise<unknown> };

export function InstallButton() {
  const [prompt, setPrompt] = useState<PromptEvent | null>(null);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setPrompt(e as PromptEvent);
    };
    const onInstalled = () => setPrompt(null);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (!prompt) return null;

  return (
    <button
      type="button"
      className="btn btn-primary fixed top-3 right-3 z-50 min-h-11 shadow-lg"
      onClick={async () => {
        setPrompt(null);
        await prompt.prompt();
      }}
    >
      Install app
    </button>
  );
}
