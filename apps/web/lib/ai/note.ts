// "Coach's note" card (spec 11 W4). Browser only. With a key: one provider call, validated, cached per week.
// Without a key, or on any failure: the template from note-template.ts.
import { chat } from './client';
import { cacheGet, cachePut } from './cache';
import { ACTIONS, isActionId, type ActionId } from './actions';
import { factsMessage } from './prompts';
import type { AiSettings } from './settings';
import { allMovesAllowed } from './validate';
import { coachNoteTemplate } from './note-template';

export type NoteFacts = {
  weakness: { key: string; evidence: string } | null;
  trends: { key: string; recent: number; previous: number | null }[];
  rating: number | null;
  target: number | null;
  goals: { title: string; progress: number; target: number }[];
};

export type CoachNote = {
  title: string;
  body: string;
  action: { id: ActionId; label: string };
  source: 'ai' | 'template';
};

/** What the model returns and what the cache stores. */
type StoredNote = { title: string; body: string; action_id: ActionId };

const MAX_TOKENS = 300;
const NUMBER = /\d+(?:\.\d+)?/g;

/** Monday (UTC) on or before `now`, as YYYY-MM-DD. Same week start as goals (spec 11). */
export function weekStart(now: Date = new Date()): string {
  const sinceMonday = (now.getUTCDay() + 6) % 7;
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - sinceMonday));
  return monday.toISOString().slice(0, 10);
}

/** One note per week and per rating, target and top weakness, so a changed fact never shows a stale note. */
const cacheKeyFor = (week: string, facts: NoteFacts): string =>
  `ccai:note:${week}:${facts.rating}:${facts.target}:${facts.weakness?.key ?? 'none'}`;

function noteSystem(): string {
  return (
    'You write one short, friendly coaching note for a chess player. Use ONLY the facts given. ' +
    'Never mention a move. Use only numbers that appear in the facts. Reply as JSON with: ' +
    'title (at most 6 words), body (one or two plain sentences), and action_id, one of: ' +
    `${Object.keys(ACTIONS).join(', ')}.`
  );
}

const noteSchema = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    body: { type: 'string' },
    action_id: { type: 'string', enum: Object.keys(ACTIONS) },
  },
  required: ['title', 'body', 'action_id'],
  additionalProperties: false,
};

/** Shape check only: a cached note is trusted for the week, so its numbers are not re-checked. */
function isStored(value: unknown): value is StoredNote {
  if (value === null || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.title === 'string' &&
    typeof v.body === 'string' &&
    v.title.trim() !== '' &&
    v.body.trim() !== '' &&
    typeof v.action_id === 'string' &&
    isActionId(v.action_id)
  );
}

function numbersIn(text: string): string[] {
  return text.match(NUMBER) ?? [];
}

/** Rule zero (spec 03): no SAN-like move in the text, and every number must appear in the facts. */
function passesChecks(note: StoredNote, facts: NoteFacts): boolean {
  const texts = [note.title, note.body];
  if (!allMovesAllowed(texts, [])) return false;
  const allowed = new Set(numbersIn(JSON.stringify(facts)));
  return texts.every((t) => numbersIn(t).every((n) => allowed.has(n)));
}

function toCard(note: StoredNote, source: CoachNote['source']): CoachNote {
  return {
    title: note.title,
    body: note.body,
    action: { id: note.action_id, label: ACTIONS[note.action_id].label },
    source,
  };
}

export async function coachNote(facts: NoteFacts, settings: AiSettings | null): Promise<CoachNote> {
  const template = coachNoteTemplate(facts);
  if (!settings) return template;
  const key = cacheKeyFor(weekStart(), facts);
  try {
    const cached = cacheGet<unknown>(key);
    if (isStored(cached)) return toCard(cached, 'ai');

    const text = await chat({
      messages: [
        { role: 'system', content: noteSystem() },
        { role: 'user', content: factsMessage(facts) },
      ],
      maxTokens: MAX_TOKENS,
      schema: { name: 'coach_note', schema: noteSchema },
    });
    const parsed: unknown = JSON.parse(text);
    if (!isStored(parsed)) return template;
    const note: StoredNote = { title: parsed.title.trim(), body: parsed.body.trim(), action_id: parsed.action_id };
    if (!passesChecks(note, facts)) return template;
    cachePut(key, note);
    return toCard(note, 'ai');
  } catch {
    return template;
  }
}
