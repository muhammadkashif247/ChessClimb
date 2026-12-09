// Display text for training contract keys (scenarios, puzzle themes).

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

// The user's own puzzle themes (GET /puzzles/themes?source=own, spec 16 §1.1). Not Lichess names.
const OWN_THEME_LABELS: Record<string, string> = {
  opening: 'Opening mistakes',
  tactic: 'Missed tactics',
  hangingPiece: 'Hanging pieces',
  mate: 'Missed mates',
};

export function ownThemeLabel(theme: string): string {
  return OWN_THEME_LABELS[theme] ?? theme;
}

// Shown when the picked own theme has no puzzles. Never fills in with other puzzles.
export function ownThemeEmptyText(theme: string): string {
  return `No ${ownThemeLabel(theme).toLowerCase()} puzzles in your last 100 games yet. Pick another theme.`;
}
