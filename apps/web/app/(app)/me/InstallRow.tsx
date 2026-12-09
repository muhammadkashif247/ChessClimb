'use client';

import { runInstallPrompt, useInstallPrompt } from '@/components/InstallButton';
import { Button } from '@/components/ui';

// More always offers the install while the browser can install the app, even after the floating button is dismissed.
export function InstallRow() {
  const prompt = useInstallPrompt();
  if (!prompt) return null;

  return (
    <div className="flex flex-col items-start gap-2">
      <p className="text-subtle">Add ChessClimb to your home screen for quicker access.</p>
      <Button onClick={() => void runInstallPrompt(prompt)}>Install app</Button>
    </div>
  );
}
