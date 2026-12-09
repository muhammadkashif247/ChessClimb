'use client';

import { useEffect, useState } from 'react';
import { Section } from '@/components/ui';
import { DEFAULT_SETTINGS, formatScore, parseSettings, pvToSan, SETTINGS_KEY, type AnalysisSettings } from '@/lib/analysis-board';
import { whiteVerdict } from '@/lib/review/plain-eval';
import { useEngineLines } from './useEngineLines';

// Strength is one plain choice; each maps to an engine depth.
const STRENGTHS = [
  { label: 'Quick', depth: 12 },
  { label: 'Normal', depth: 16 },
  { label: 'Deep', depth: 20 },
];
// Always three lines. The count is not offered as a setting.
const LINES = 3;

// The strength whose depth is closest to the saved one.
function strengthOf(depth: number): number {
  return STRENGTHS.reduce((best, s) => (Math.abs(s.depth - depth) < Math.abs(best.depth - depth) ? s : best)).depth;
}

// Best moves for the current position, scored from White's view. Settings are kept in localStorage.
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
      title="Best moves"
      action={
        <label className="flex items-center gap-2 text-sm text-subtle">
          Strength
          <select
            className="rounded-md border border-line-strong bg-surface px-2 py-1 text-ink"
            value={strengthOf(settings.depth)}
            onChange={(e) => update({ ...settings, depth: Number(e.target.value) })}
          >
            {STRENGTHS.map((s) => (
              <option key={s.label} value={s.depth}>
                {s.label}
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
              <span className="font-semibold">
                {whiteVerdict(line.cp, line.mate, sideToMove)}{' '}
                <span className="text-xs font-normal tabular-nums text-faint">{formatScore(line, sideToMove)}</span>
              </span>
              <span className="text-subtle">{pvToSan(fen, line.pv_uci, 8).join(' ')}</span>
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}
