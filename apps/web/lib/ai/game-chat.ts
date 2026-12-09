// The game assistant (spec 18): facts from the live review, one AI reply validated against the SANs supplied,
// and the engine template as the fallback. BYOK: only chat() sends anything, and only to the provider.
import { chat } from './client';
import { evalText } from './format';
import {
  allowedSans,
  aiErrorText,
  mentionedMove,
  positionFacts,
  templateText,
  type PositionFacts,
  type HistoryTurn,
  type PositionAnswer,
} from './position-chat';
import { coachSystem } from './prompts';
import { allMovesAllowed, bare, tokens } from './validate';
import type { Label } from '@/lib/engine/win';
import { keyMoments, sideSummary, type Side } from '@/lib/review/score';
import type { Analysis, LiveMove } from '@/lib/review/types';

const WORST = 12;
const HISTORY_SENT = 6;
const REPLY_TOKENS = 400;
const MISTAKES = ['inaccuracy', 'mistake', 'blunder'];

export type WorstError = {
  move: number;
  played_san: string;
  best_san: string;
  best_line: string[];
  eval_before: string;
  eval_after: string;
  win_drop: number;
};

export type GameFacts = {
  players: Record<Side, { name: string; rating: number | null }>;
  you: Side;
  result: string;
  date: string;
  accuracy: Record<Side, number | null>;
  your_labels: Record<Label, number>;
  key_moments: { move: number; san: string; side: Side; swing: number }[];
  worst_errors: WorstError[];
  game_sans: string;
};

// discarded: the AI wrote a reply that named a move outside the facts, so the engine template was used.
export type GameAnswer = PositionAnswer & { discarded: boolean };

export type AskGameInput = {
  analysis: Analysis;
  current: number;
  band: string;
  history: HistoryTurn[];
  question: string;
};

/** Full-move number of the move at index `index` in the game (0-based): 1 for 1. e4. */
function moveNumber(index: number): number {
  return Math.floor(index / 2) + 1;
}

/** Side that played the move at index `index`, from the start position. */
function sideOf(index: number): Side {
  return index % 2 === 0 ? 'white' : 'black';
}

/** "1. e4 e5 2. Nf3 Nc6" */
export function numberedSans(sans: string[]): string {
  return sans.map((san, i) => (i % 2 === 0 ? `${moveNumber(i)}. ${san}` : san)).join(' ');
}

function worstOf(moves: LiveMove[], you: Side): WorstError[] {
  return moves
    .filter((m) => m.side === you && MISTAKES.includes(m.label))
    .sort((a, b) => b.win_before - b.win_after - (a.win_before - a.win_after))
    .slice(0, WORST)
    .map((m) => ({
      move: moveNumber(m.ply),
      played_san: m.played_san,
      best_san: m.best_san,
      best_line: m.pv_san.slice(0, 4),
      eval_before: evalText(m.cp_before, m.mate_before),
      eval_after: evalText(m.cp_after, m.mate_after),
      win_drop: Math.round(m.win_before - m.win_after),
    }));
}

/** Facts about the whole game, all from the analysis already on the page. */
export function gameFacts(analysis: Analysis): GameFacts {
  const { game, moves, sans, series } = analysis;
  const scored = moves.map((m) => ({
    side: m.side,
    label: m.label,
    accuracy: m.accuracy,
  }));
  const white = sideSummary(scored, 'white');
  const black = sideSummary(scored, 'black');
  const yours = sideSummary(scored, game.color);
  const rounded = (acc: number | null) => (acc === null ? null : Math.round(acc));
  return {
    players: {
      white: { name: game.white.username, rating: game.white.rating },
      black: { name: game.black.username, rating: game.black.rating },
    },
    you: game.color,
    result: game.result,
    date: game.end_time.slice(0, 10),
    accuracy: {
      white: rounded(white.accuracy),
      black: rounded(black.accuracy),
    },
    your_labels: yours.counts,
    key_moments: keyMoments(series).map((m) => ({
      move: moveNumber(m.ply - 1),
      san: sans[m.ply - 1] ?? '',
      side: sideOf(m.ply - 1),
      swing: Math.round(m.swing),
    })),
    worst_errors: worstOf(moves, game.color),
    game_sans: numberedSans(sans),
  };
}

// Where the board is: the start, or after the move that led to ply `current`.
function onScreen(sans: string[], current: number): string {
  if (current === 0) return 'the start position';
  return `after move ${moveNumber(current - 1)} (${sans[current - 1]})`;
}

/** Moves a reply may name: the cited errors (played, best, PV), the key moments, the board facts, and game moves the question names. */
export function allowedMoves(analysis: Analysis, game: GameFacts, board: PositionFacts, question: string): string[] {
  const played = new Set(analysis.sans.map(bare));
  const named = tokens(question).map(bare).filter((san) => played.has(san));
  return [
    ...game.worst_errors.flatMap((e) => [e.played_san, e.best_san, ...e.best_line]),
    ...game.key_moments.map((m) => m.san),
    ...allowedSans(board),
    ...named,
  ];
}

/** Answers a question about the game and the board on screen. Never throws for AI failures. */
export async function askGame({ analysis, current, band, history, question }: AskGameInput): Promise<GameAnswer> {
  const fen = analysis.fens[current];
  const board = await positionFacts(fen, mentionedMove(fen, question));
  const game = gameFacts(analysis);
  const boardFacts = {
    on_screen: onScreen(analysis.sans, current),
    fen,
    ...board,
  };
  const allowed = allowedMoves(analysis, game, board, question);
  const template = templateText(board);
  const system =
    `${coachSystem(band, '')}\n\nAnswer only from the game facts and board facts you are given. ` +
    'Cite a move of this game as "move N" (its full-move number). Never mention a move not in the facts.';
  try {
    const reply = (
      await chat({
        messages: [
          { role: 'system', content: system },
          ...history.slice(-HISTORY_SENT),
          {
            role: 'user',
            content: `Game facts: ${JSON.stringify(game)}\nBoard facts: ${JSON.stringify(boardFacts)}\nQuestion: ${question}`,
          },
        ],
        maxTokens: REPLY_TOKENS,
      })
    ).trim();
    if (reply === '') return { text: template, source: 'engine', notice: null, discarded: false };
    if (allMovesAllowed([reply], allowed)) return { text: reply, source: 'ai', notice: null, discarded: false };
    return { text: template, source: 'engine', notice: null, discarded: true };
  } catch (err) {
    return { text: template, source: 'engine', notice: aiErrorText(err), discarded: false };
  }
}
