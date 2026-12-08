// UCI output parsing, ported from apps/api/src/engine/uci.rs. Scores are from the side to move's view.
import type { Eval } from '@/lib/types/analysis';

const isBestmove = (line: string): boolean => line.startsWith('bestmove');

// The move in a `bestmove e2e4 ponder e7e5` line, or null for `(none)`.
export function parseBestmove(lines: string[]): string | null {
  const line = [...lines].reverse().find(isBestmove);
  const mv = line?.trim().split(/\s+/)[1];
  return mv && mv !== '(none)' ? mv : null;
}

const intToken = (t: string | undefined): number | null => (t && /^-?\d+$/.test(t) ? Number(t) : null);

// Reads the last scored `info` line before `bestmove`: its score and principal variation.
export function parseAnalysis(lines: string[]): Eval {
  const best_uci = parseBestmove(lines);
  if (best_uci === null) throw new Error('engine gave no move');
  const info = [...lines].reverse().find((l) => l.startsWith('info ') && l.includes(' score '));
  if (!info) throw new Error('engine sent no score');
  const tokens = info.trim().split(/\s+/);
  const at = tokens.indexOf('score');
  const value = intToken(tokens[at + 2]);
  if (value === null) throw new Error('score has no value');
  const kind = tokens[at + 1];
  if (kind !== 'cp' && kind !== 'mate') throw new Error(`unknown score kind in ${info}`);
  const pv = tokens.indexOf('pv');
  return {
    best_uci,
    cp: kind === 'cp' ? value : null,
    mate: kind === 'mate' ? value : null,
    pv_uci: pv >= 0 ? tokens.slice(pv + 1) : [],
  };
}
