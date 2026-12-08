// Fixed action ids the coach may link to (specs/11, "Actions"). The model only names ids; hrefs live here.

export const ACTIONS = {
  puzzles: { href: '/puzzles', label: 'Solve puzzles' },
  mistakes: { href: '/train/mistakes', label: 'Fix your mistakes' },
  drill: { href: '/drill', label: 'Open the drill' },
  scenarios: { href: '/scenarios', label: 'Try a scenario' },
  openings: { href: '/openings', label: 'Review openings' },
  lessons: { href: '/learn', label: 'Read a lesson' },
  losses: { href: '/games?filter=losses', label: 'Review your losses' },
} as const;

export type ActionId = keyof typeof ACTIONS;
export type ActionRef = { id: ActionId; label: string; href: string };

const MAX_ACTIONS = 2;
const PREFIX = 'ACTIONS:';

export function isActionId(id: string): id is ActionId {
  return Object.prototype.hasOwnProperty.call(ACTIONS, id);
}

export function actionRef(id: ActionId): ActionRef {
  return { id, label: ACTIONS[id].label, href: ACTIONS[id].href };
}

/**
 * Strips every `ACTIONS:` line from an AI reply. The last one names the actions: only known ids are kept,
 * at most 2, in the order given and without repeats.
 */
export function parseActions(text: string): { text: string; actions: ActionRef[] } {
  const lines = text.split('\n');
  const kept = lines.filter((line) => !line.trimStart().startsWith(PREFIX));
  const last = lines.filter((line) => line.trimStart().startsWith(PREFIX)).at(-1);
  const ids = (last ?? '').slice(last ? last.indexOf(PREFIX) + PREFIX.length : 0).split(',');
  const actions: ActionRef[] = [];
  for (const raw of ids) {
    const id = raw.trim();
    if (!isActionId(id) || actions.some((a) => a.id === id)) continue;
    actions.push(actionRef(id));
    if (actions.length === MAX_ACTIONS) break;
  }
  return { text: kept.join('\n').trim(), actions };
}

/** Prompt text telling the model how to name actions. Append it to a chat system prompt. */
export function actionsInstruction(): string {
  const options = (Object.keys(ACTIONS) as ActionId[]).map((id) => `${id} (${ACTIONS[id].label})`).join(', ');
  return (
    'If one of these actions helps the player most, end your reply with one line `ACTIONS: id1,id2` ' +
    `naming at most 2 ids. Allowed ids: ${options}. Use no other ids. Otherwise leave the line out.`
  );
}
