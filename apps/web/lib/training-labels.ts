// Display text for training contract keys (scenarios, puzzle themes, openings).

const OBJECTIVES: Record<string, string> = {
  hold: 'Hold the position',
  convert: 'Convert your advantage',
  survive: 'Survive the attack',
  win: 'Win the game',
};

export function objectiveLabel(objective: string): string {
  return OBJECTIVES[objective] ?? objective;
}

export const BEST_STATUS_LABELS: Record<string, string> = {
  none: 'Not tried yet',
  passed: 'Passed',
  failed: 'Not passed yet',
};

// Lichess theme names used by the puzzle picker (plus our own puzzle themes).
export const PUZZLE_THEMES: { value: string; label: string }[] = [
  { value: 'mateIn1', label: 'Mate in one' },
  { value: 'mate', label: 'Checkmate' },
  { value: 'backRankMate', label: 'Back-rank mate' },
  { value: 'fork', label: 'Fork' },
  { value: 'pin', label: 'Pin' },
  { value: 'skewer', label: 'Skewer' },
  { value: 'hangingPiece', label: 'Hanging piece' },
  { value: 'discoveredAttack', label: 'Discovered attack' },
  { value: 'endgame', label: 'Endgame' },
  { value: 'sacrifice', label: 'Sacrifice' },
];

// Moves as numbered text: ["e4","e5","Nf3"] becomes "1. e4 e5 2. Nf3".
export function formatLine(sans: string[]): string {
  const parts: string[] = [];
  sans.forEach((san, i) => {
    parts.push(i % 2 === 0 ? `${i / 2 + 1}. ${san}` : san);
  });
  return parts.join(' ');
}

// "Move N" for a 0-based ply (the same ply numbering as MoveAnalysis).
export function moveNumber(ply: number): number {
  return Math.floor(ply / 2) + 1;
}
