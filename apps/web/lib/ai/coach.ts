// Coach chat (spec 03 `coach_chat`). Never cached. Stored only after a reply. Errors are thrown:
// the UI shows a friendly "coach unavailable" message, there is no template for chat.
import type { CoachContext } from '@/lib/types';
import { formatDate } from '@/lib/format';
import { chat } from './client';
import { appendChat, loadChat } from './chat-history';
import { actionsInstruction } from './actions';
import { coachSystem } from './prompts';

const HISTORY_SENT = 6;
const MAX_CHARS = 2000;
const REPLY_TOKENS = 400;

/** Stockfish facts for the position the user asked about (depth 12, side to move). */
export type EngineFacts = { best_san: string; eval: string; pv_san: string[] };

export function contextText(ctx: CoachContext): string {
  const lines = [
    `Weak spots: ${ctx.weakness_top.length ? ctx.weakness_top.map((w) => w.key).join(', ') : 'none yet'}`,
    `Current rating: ${ctx.rating ?? 'unknown'}`,
  ];
  for (const w of ctx.weakness_top) lines.push(`Evidence for ${w.key}: ${w.evidence}`);
  if (ctx.target !== null) lines.push(`Ladder target: ${ctx.target}`);
  for (const g of ctx.goals.filter((g) => g.status === 'active')) {
    lines.push(`Active goal: ${g.title} (${g.progress}/${g.target})`);
  }
  for (const g of ctx.recent_games) {
    const tags = g.tags.length ? g.tags.join(', ') : 'none';
    lines.push(`Recent game: ${g.result} as ${g.opening ?? 'unknown opening'}; tags: ${tags}`);
  }
  if (ctx.worst_moves.length) {
    lines.push('Worst moves in your recent games:');
    for (const m of ctx.worst_moves) lines.push(`- ${worstMoveLine(m)}`);
  }
  if (ctx.opening_mistakes.length) {
    lines.push('Repeated opening mistakes:');
    for (const o of ctx.opening_mistakes) {
      lines.push(`- ${o.opening ?? 'unknown opening'} (${o.color}): played ${o.played_san}, best ${o.best_san}, ${o.count} games`);
    }
  }
  return lines.join('\n');
}

// One compact fact line per move, e.g. "Game vs Denis5440, 8 Dec 2026, move 6: played b5, best Nf5, ...".
function worstMoveLine(m: CoachContext['worst_moves'][number]): string {
  const tags = m.tags.length ? m.tags.join(', ') : 'none';
  const chance = `win chance ${Math.round(m.win_before)}% → ${Math.round(m.win_after)}%`;
  return (
    `Game vs ${m.opp_username}, ${formatDate(m.end_time)}, move ${m.move_no}: ` +
    `played ${m.played_san}, best ${m.best_san}, ${chance} (${tags}) [review/${m.game_id}]`
  );
}

export async function sendCoachMessage(ctx: CoachContext, text: string, engine?: EngineFacts): Promise<string> {
  const content = text.trim();
  if (content === '' || content.length > MAX_CHARS) throw new RangeError('invalid_message');
  const question = engine
    ? `${content}\n\nPosition facts from the engine (depth 12, side to move): ${JSON.stringify(engine)}`
    : content;
  const history = loadChat().slice(-HISTORY_SENT);
  const reply = (
    await chat({
      messages: [
        { role: 'system', content: `${coachSystem(ctx.band, contextText(ctx))}\n\n${actionsInstruction()}` },
        ...history,
        { role: 'user', content: question },
      ],
      maxTokens: REPLY_TOKENS,
    })
  ).trim();
  appendChat([
    { role: 'user', content },
    { role: 'assistant', content: reply },
  ]);
  return reply;
}
