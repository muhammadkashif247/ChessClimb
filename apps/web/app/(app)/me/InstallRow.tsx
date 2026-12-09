'use client';

import { runInstallPrompt, useInstallPrompt } from '@/components/InstallButton';

// Me always offers the install while the browser can install the app, even after the floating button is dismissed.
export function InstallRow() {
  const prompt = useInstallPrompt();
  if (!prompt) return null;

  return (
    <section className="card flex flex-col gap-2">
      <p className="text-subtle">Add ChessClimb to your home screen for quicker access.</p>
      <button type="button" className="btn btn-primary w-fit" onClick={() => void runInstallPrompt(prompt)}>
        Install app
      </button>
    </section>
  );
}
