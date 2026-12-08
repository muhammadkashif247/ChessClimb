// "Ask about this position" (spec 12 §2). Stockfish supplies every fact; the AI only words them, and its reply
// is validated against the supplied SANs. Any failure gives the engine template. History is kept by the caller.
import { Chess } from 'chess.js';
import { boardAscii } from '@/lib/review/facts';
import { evalText } from './format';
import { chat, AiError } from './client';
import { coachSystem } from './prompts';
import { allMovesAllowed, tokens, bare } from './validate';
import { applySan } from '@/lib/chess';
import { coachFactsFrom, pvToSan } from '@/components/train-engine';
import type { EngineFacts } from './coach';
import { getEngine } from '@/lib/engine/engine';
import { winDrop } from '@/lib/engine/win';

const CHECK_NODES = 200_000;
const REPLY_TOKENS = 400;
const HISTORY_SENT = 4;
const HISTORY_CHARS = 600;

export type AskedMove = {
  san: string;
  // Eval for the side to move after the asked move (the opponent), as coachFacts words it.
  eval_after: string;
  reply_san: string[];
  // Win chance the mover gave up, in percent.
  win_drop: number;
};

export type PositionFacts = EngineFacts & { asked?: AskedMove };

export type PositionAnswer = {
  text: string;
  source: 'ai' | 'engine';
  // Why the AI answer was not used, for the user to see. Null for no key and for a bad reply.
  notice: string | null;
};

export type HistoryTurn = { role: 'user' | 'assistant'; content: string };

export type AskInput = {
  fen: string;
  band: string;
  context: string;
  history: HistoryTurn[];
  question: string;
};

/** The first SAN token in `text` that is legal in `fen`, as chess.js spells it, or null. */
export function mentionedMove(fen: string, text: string): string | null {
  for (const token of tokens(text)) {
    try {
      const move = new Chess(fen).move(bare(token));
      return move.san;
    } catch {
      // Not legal here: try the next token.
    }
  }
  return null;
}

/** Engine facts for `fen` (one evaluation, reused as the "before" eval); when `asked` is a legal SAN, also its eval, reply line and win drop. */
export async function positionFacts(fen: string, asked: string | null = null): Promise<PositionFacts> {
  const engine = getEngine();
  const before = await engine.evaluate(fen, { nodes: CHECK_NODES });
  const base = coachFactsFrom(fen, before);
  const after = asked ? applySan(fen, asked) : null;
  if (!asked || !after) return base;
  const next = await engine.evaluate(after.fen, { nodes: CHECK_NODES });
  return {
    ...base,
    asked: {
      san: asked,
      eval_after: evalText(next.cp, next.mate),
      reply_san: pvToSan(after.fen, next.pv_uci),
      win_drop: Math.max(0, Math.round(winDrop(before, next))),
    },
  };
}

/** Every SAN the reply may name: the best move, the PV, and the asked move with its reply line. */
export function allowedSans(facts: PositionFacts): string[] {
  const asked = facts.asked ? [facts.asked.san, ...facts.asked.reply_san] : [];
  return [facts.best_san, ...facts.pv_san, ...asked].filter((san) => san !== '');
}

/** The engine template answer (spec 12 §2). */
export function templateText(facts: PositionFacts): string {
  const best = facts.best_san
    ? `The engine's best move here is ${facts.best_san} (${facts.eval}).`
    : `The engine has no move here (${facts.eval}).`;
  if (!facts.asked) return best;
  const reply = facts.asked.reply_san.length ? ` The engine answers ${facts.asked.reply_san.join(' ')}.` : '';
  const drop = Math.max(0, facts.asked.win_drop);
  const verdict = drop > 0 ? `loses about ${drop}% winning chances.` : 'keeps your chances.';
  return `${best} ${facts.asked.san} ${verdict}${reply}`;
}

/** The user message: board, FEN, the facts as JSON, then the question last. */
function userContent(fen: string, facts: PositionFacts, question: string): string {
  return [boardAscii(fen), `FEN: ${fen}`, `Facts: ${JSON.stringify(facts)}`, `Question: ${question}`].join('\n');
}

/** Maps an AI error to a sentence for the user. A missing key is not an error here: the panel links to settings. */
export function aiErrorText(err: unknown): string | null {
  if (err instanceof AiError) {
    if (err.code === 'no_key') return null;
    if (err.code === 'http' && (err.status === 401 || err.status === 403)) {
      return 'Your AI key was rejected. Check it in AI settings.';
    }
    if (err.code === 'http' && err.status === 429) return 'Your AI provider is busy or out of quota. Try again later.';
    if (err.code === 'timeout') return 'The coach took too long to answer. Try again.';
    if (err.code === 'network') return 'Could not reach your AI provider. Check your connection.';
  }
  return 'The coach could not answer right now. Try again.';
}

/** Answers a question about `fen`. Never throws for AI failures: the engine template is the fallback. */
export async function askPosition({ fen, band, context, history, question }: AskInput): Promise<PositionAnswer> {
  const facts = await positionFacts(fen, mentionedMove(fen, question));
  const template = templateText(facts);
  const system = `${coachSystem(band, context)}\n\nAnswer only from these engine facts; never mention a move not listed.`;
  try {
    const reply = (
      await chat({
        messages: [
          { role: 'system', content: system },
          ...history.slice(-HISTORY_SENT).map((h) => ({ ...h, content: h.content.slice(0, HISTORY_CHARS) })),
          { role: 'user', content: userContent(fen, facts, question) },
        ],
        maxTokens: REPLY_TOKENS,
      })
    ).trim();
    if (reply !== '' && allMovesAllowed([reply], allowedSans(facts))) {
      return { text: reply, source: 'ai', notice: null };
    }
    return { text: template, source: 'engine', notice: null };
  } catch (err) {
    return { text: template, source: 'engine', notice: aiErrorText(err) };
  }
}
