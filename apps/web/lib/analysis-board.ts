// Pure helpers for the analysis board: score text, PV in SAN, the move line and saved settings.
import { Chess } from 'chess.js';
import { applyUci, uciToSan } from './chess';
import type { Line } from './engine/uci';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

// Score as White sees it: `+1.2`, `-0.5`, `0.0`, `#3`, `#-2`.
export function formatScore(line: Pick<Line, 'cp' | 'mate'>, sideToMove: 'w' | 'b'): string {
  const sign = sideToMove === 'w' ? 1 : -1;
  if (line.mate !== null) return `#${sign * line.mate}`;
  const pawns = Math.round((sign * (line.cp ?? 0)) / 10) / 10;
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

// The first `limit` moves of a PV as SAN. Stops at the first move that is illegal from where it stands.
export function pvToSan(fen: string, pvUci: string[], limit = 8): string[] {
  const out: string[] = [];
  let current = fen;
  for (const uci of pvUci.slice(0, limit)) {
    const san = uciToSan(current, uci);
    const next = applyUci(current, uci);
    if (san === null || next === null) break;
    out.push(san);
    current = next;
  }
  return out;
}

// The walk through a game. fens[i] is the position after i moves; ucis[i] leads from fens[i] to fens[i + 1].
// `index` is the position on screen.
export type MoveLine = { fens: string[]; ucis: string[]; index: number };

export function newLine(fen: string): MoveLine {
  return { fens: [fen], ucis: [], index: 0 };
}

export function currentFen(line: MoveLine): string {
  return line.fens[line.index];
}

export function lastMove(line: MoveLine): string | null {
  return line.index > 0 ? line.ucis[line.index - 1] : null;
}

// A free move extends the line and cuts off any moves after the current position. Null when illegal.
export function makeMove(line: MoveLine, uci: string): MoveLine | null {
  const next = applyUci(currentFen(line), uci);
  if (next === null) return null;
  return {
    fens: [...line.fens.slice(0, line.index + 1), next],
    ucis: [...line.ucis.slice(0, line.index), uci],
    index: line.index + 1,
  };
}

export function stepBack(line: MoveLine): MoveLine {
  return line.index > 0 ? { ...line, index: line.index - 1 } : line;
}

export function stepForward(line: MoveLine): MoveLine {
  return line.index < line.ucis.length ? { ...line, index: line.index + 1 } : line;
}

// The whole line in SAN, from the first position.
export function lineSan(line: MoveLine): string[] {
  return pvToSan(line.fens[0], line.ucis, line.ucis.length);
}

// A FEN if the text is one, else a PGN. Null when it is neither (never throws).
export function loadLine(text: string): MoveLine | null {
  const input = text.trim();
  if (!input) return null;
  const fen = validFen(input);
  return fen ? newLine(fen) : loadPgn(input);
}

// The normalised FEN, or null when it does not parse.
export function validFen(fen: string | null | undefined): string | null {
  if (!fen) return null;
  try {
    return new Chess(fen).fen();
  } catch {
    return null;
  }
}

function loadPgn(pgn: string): MoveLine | null {
  const game = new Chess();
  try {
    game.loadPgn(pgn);
  } catch {
    return null;
  }
  const ucis = game.history({ verbose: true }).map((m) => `${m.from}${m.to}${m.promotion ?? ''}`);
  while (game.undo()) {
    // Rewind to the game's start position, which may come from a FEN header.
  }
  let line = newLine(game.fen());
  for (const uci of ucis) {
    const next = makeMove(line, uci);
    if (next === null) return null;
    line = next;
  }
  return line;
}

export type AnalysisSettings = { depth: number; lines: number };

export const DEFAULT_SETTINGS: AnalysisSettings = { depth: 16, lines: 2 };

export const SETTINGS_KEY = 'cc:analysis:settings';

// Reads the saved settings. Anything missing or out of range falls back to the default.
export function parseSettings(raw: string | null): AnalysisSettings {
  try {
    const saved = JSON.parse(raw ?? 'null') as Partial<AnalysisSettings> | null;
    const depth = saved?.depth;
    const lines = saved?.lines;
    return {
      depth: typeof depth === 'number' && Number.isInteger(depth) && depth >= 10 && depth <= 22 ? depth : DEFAULT_SETTINGS.depth,
      lines: lines === 1 || lines === 2 || lines === 3 ? lines : DEFAULT_SETTINGS.lines,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}
