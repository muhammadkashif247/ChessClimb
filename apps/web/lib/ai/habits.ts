// One-line habit question for a game tag or Lichess theme. Accepts snake_case, camelCase or spaces.

const QUESTIONS: Record<string, string> = {
  hung_piece: 'Before you move: what is undefended after your move?',
  hanging_piece: 'Before you move: what is undefended after your move?',
  fork: 'Which of their pieces can attack two of yours?',
  pin: 'Is any of your pieces pinned to a more valuable piece behind it?',
  skewer: 'Can you attack a valuable piece so it must move and expose the one behind it?',
  mate: 'Before you move: does a check leave their king with no safe square?',
  missed_mate: 'Before you move: does a check leave their king with no safe square?',
  back_rank_mate: 'Is their king stuck on its back rank with no escape square?',
  smothered_mate: 'Are their own pieces blocking every square around their king?',
  opening_error: 'Before you move: what is the main idea of this opening move?',
  missed_tactic: 'Before you move: have you checked every check, capture and threat?',
  time_trouble: 'Before a fast move: what is the one threat you must check?',
  fast_blunder: 'Before a fast move: what is the one threat you must check?',
};

const FALLBACK = 'Before you move: what does your opponent threaten right now?';
const MATE_PATTERN = /^mate(_?in_?\d+)?$/;

/** "backRankMate", "back rank mate" and "back_rank_mate" all become "back_rank_mate". */
function normalise(tagOrTheme: string): string {
  return tagOrTheme
    .replace(/([a-z])([A-Z])/g, '$1_$2')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

export function habitQuestion(tagOrTheme: string): string {
  const key = normalise(tagOrTheme);
  if (Object.prototype.hasOwnProperty.call(QUESTIONS, key)) return QUESTIONS[key];
  if (MATE_PATTERN.test(key)) return QUESTIONS.mate;
  return FALLBACK;
}
