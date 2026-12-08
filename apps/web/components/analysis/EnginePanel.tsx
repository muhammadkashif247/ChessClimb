'use client';

import { useEffect, useState } from 'react';
import { DEFAULT_SETTINGS, formatScore, parseSettings, pvToSan, SETTINGS_KEY, type AnalysisSettings } from '@/lib/analysis-board';
import { useEngineLines } from './useEngineLines';

const DEPTHS = Array.from({ length: 13 }, (_, i) => 10 + i);
const LINE_COUNTS = [1, 2, 3];

// Engine lines for the current position, scored from White's view. Settings are kept in localStorage.
export function EnginePanel({ fen }: { fen: string }) {
  // Null until the saved settings are read, so the engine does not run twice on mount.
  const [saved, setSaved] = useState<AnalysisSettings | null>(null);
  const settings = saved ?? DEFAULT_SETTINGS;
  const sideToMove = fen.split(' ')[1] === 'b' ? 'b' : 'w';
  const { lines, failed } = useEngineLines(saved ? fen : null, settings.depth, settings.lines);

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
    <section aria-labelledby="engine-title" className="card flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="engine-title" className="text-h2 font-bold">
          Engine
        </h2>
        <div className="flex gap-3 text-sm">
          <label className="flex items-center gap-1.5">
            Depth
            <select
              className="rounded-md border-2 border-line-strong bg-surface-3 px-2 py-1"
              value={settings.depth}
              onChange={(e) => update({ ...settings, depth: Number(e.target.value) })}
            >
              {DEPTHS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1.5">
            Lines
            <select
              className="rounded-md border-2 border-line-strong bg-surface-3 px-2 py-1"
              value={settings.lines}
              onChange={(e) => update({ ...settings, lines: Number(e.target.value) })}
            >
              {LINE_COUNTS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {failed && <p className="text-danger">The engine could not start. Reload the page to try again.</p>}
      {!failed && lines === null && <p className="text-subtle">Analysing…</p>}
      {!failed && lines?.length === 0 && <p className="text-subtle">No moves here, so the game is over.</p>}
      {!failed && lines && lines.length > 0 && (
        <ol className="flex flex-col gap-2">
          {lines.map((line) => (
            <li key={line.multipv} className="flex flex-col gap-0.5">
              <span className="font-bold tabular-nums">{formatScore(line, sideToMove)}</span>
              <span className="text-subtle">{pvToSan(fen, line.pv_uci, 8).join(' ')}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
