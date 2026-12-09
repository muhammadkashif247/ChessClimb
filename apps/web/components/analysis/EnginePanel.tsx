'use client';

import { useEffect, useState } from 'react';
import { Section } from '@/components/ui';
import { DEFAULT_SETTINGS, formatScore, parseSettings, pvToSan, SETTINGS_KEY, type AnalysisSettings } from '@/lib/analysis-board';
import { useEngineLines } from './useEngineLines';

// Engine depths offered in the Depth picker.
const DEPTHS = [12, 16, 20];
// Always three lines. The count is not offered as a setting.
const LINES = 3;

// The depth in the picker that is closest to the saved one.
function nearestDepth(depth: number): number {
  return DEPTHS.reduce((best, d) => (Math.abs(d - depth) < Math.abs(best - depth) ? d : best));
}

// Engine lines for the current position, scored from White's view. Settings are kept in localStorage.
export function EnginePanel({ fen }: { fen: string }) {
  // Null until the saved settings are read, so the engine does not run twice on mount.
  const [saved, setSaved] = useState<AnalysisSettings | null>(null);
  const settings = saved ?? DEFAULT_SETTINGS;
  const sideToMove = fen.split(' ')[1] === 'b' ? 'b' : 'w';
  const { lines, failed } = useEngineLines(saved ? fen : null, settings.depth, LINES);

  useEffect(() => {
    setSaved(parseSettings(localStorage.getItem(SETTINGS_KEY)));
  }, []);

  function update(next: AnalysisSettings) {
    setSaved(next);
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // Storage is full or blocked: the new settings still apply for this visit.
    }
  }

  return (
    <Section
      title="Engine lines"
      action={
        <label className="flex items-center gap-2 text-sm text-subtle">
          Depth
          <select
            className="rounded-md border border-line-strong bg-surface px-2 py-1 text-ink"
            value={nearestDepth(settings.depth)}
            onChange={(e) => update({ ...settings, depth: Number(e.target.value) })}
          >
            {DEPTHS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
      }
    >
      {failed && <p className="text-danger">The engine could not start. Reload the page to try again.</p>}
      {!failed && lines === null && <p className="text-subtle">Analysing…</p>}
      {!failed && lines?.length === 0 && <p className="text-subtle">No moves here, so the game is over.</p>}
      {!failed && lines && lines.length > 0 && (
        <ol className="flex flex-col gap-3">
          {lines.map((line) => (
            <li key={line.multipv} className="flex flex-col gap-0.5">
              <span className="font-semibold tabular-nums">{formatScore(line, sideToMove)}</span>
              <span className="text-subtle">{pvToSan(fen, line.pv_uci, 8).join(' ')}</span>
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}
