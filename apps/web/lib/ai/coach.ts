// Coach chat (spec 03 `coach_chat`). Never cached. Stored only after a reply. Errors are thrown:
// the UI shows a friendly "coach unavailable" message, there is no template for chat.
import type { CoachContext } from '@/lib/types';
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
  if (ctx.target !== null) lines.push(`Ladder target: ${ctx.target}`);
  for (const g of ctx.goals.filter((g) => g.status === 'active')) {
    lines.push(`Active goal: ${g.title} (${g.progress}/${g.target})`);
  }
  for (const g of ctx.recent_games) {
    const tags = g.tags.length ? g.tags.join(', ') : 'none';
    lines.push(`Recent game: ${g.result} as ${g.opening ?? 'unknown opening'}; tags: ${tags}`);
  }
  return lines.join('\n');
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
