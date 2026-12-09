'use client';

import { useEffect, useState } from 'react';
import { clientApi } from '@/lib/client-api';
import type { PuzzleSource } from '@/lib/offline';
import { ownThemeLabel, PUZZLE_THEMES } from '@/lib/training-labels';
import type { PuzzleThemesResponse } from '@/lib/types';

type Props = {
  source: PuzzleSource;
  value: string;
  disabled: boolean;
  onChange: (theme: string) => void;
};

type OwnTheme = { theme: string; count: number };

// Library: "My weaknesses" (empty value) picks themes from the user's weak spots (Lichess names).
// Own: "All your puzzles" (empty value), then the user's own themes with counts (spec 16 §1.1).
export function ThemePicker({ source, value, disabled, onChange }: Props) {
  const [own, setOwn] = useState<OwnTheme[]>([]);

  useEffect(() => {
    if (source !== 'own') return;
    clientApi<PuzzleThemesResponse>('/puzzles/themes?source=own')
      .then((res) => setOwn(res.items))
      .catch(() => setOwn([]));
  }, [source]);

  return (
    <label className="flex w-fit max-w-full min-w-0 flex-wrap items-center gap-2 text-sm text-subtle">
      Show
      <select
        className="min-h-10 max-w-full min-w-0 rounded-md border border-line bg-surface px-2.5 text-ink"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
      >
        {source === 'own' ? (
          <>
            <option value="">All your puzzles</option>
            {own.map((t) => (
              <option key={t.theme} value={t.theme}>
                {`${ownThemeLabel(t.theme)} (${t.count})`}
              </option>
            ))}
          </>
        ) : (
          <>
            <option value="">My weaknesses</option>
            {PUZZLE_THEMES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </>
        )}
      </select>
    </label>
  );
}
