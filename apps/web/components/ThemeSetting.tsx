'use client';

import { useEffect, useState } from 'react';
import { Segmented } from '@/components/ui';
import { readPref, setPref, type ThemePref } from '@/lib/theme';

const OPTIONS: { value: ThemePref; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

// Appearance: System follows the device, Light and Dark stay fixed. Saved on this device only.
export function ThemeSetting() {
  // Starts on System (the server cannot read localStorage); the saved choice loads after mount.
  const [pref, setPrefState] = useState<ThemePref>('system');

  useEffect(() => {
    setPrefState(readPref());
  }, []);

  function choose(value: string) {
    const next = value as ThemePref;
    setPrefState(next);
    setPref(next);
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-1">
      <span className="font-medium">Appearance</span>
      <Segmented label="Appearance" options={OPTIONS} value={pref} onChange={choose} />
    </div>
  );
}
