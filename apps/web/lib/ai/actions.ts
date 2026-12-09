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
// `review/{game_id}` is the one dynamic id: the game's review page. The id must be a UUID and one of the
// game ids in the coach context, or the action is dropped.
export type ActionRef = { id: string; label: string; href: string };
const REVIEW = /^review\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

const MAX_ACTIONS = 2;
const PREFIX = 'ACTIONS:';

export function isActionId(id: string): id is ActionId {
  return Object.prototype.hasOwnProperty.call(ACTIONS, id);
}

export function actionRef(id: ActionId): ActionRef {
  return { id, label: ACTIONS[id].label, href: ACTIONS[id].href };
}

function resolve(raw: string, gameIds: readonly string[]): ActionRef | null {
  if (isActionId(raw)) return actionRef(raw);
  const game = REVIEW.exec(raw);
  if (!game || !gameIds.includes(game[1])) return null;
  return { id: raw, label: 'Review that game', href: `/review/${game[1]}` };
}

/**
 * Strips every `ACTIONS:` line from an AI reply. The last one names the actions: only known ids are kept,
 * at most 2, in the order given and without repeats. A review id is kept only if it is in gameIds.
 */
export function parseActions(
  text: string,
  gameIds: readonly string[],
): { text: string; actions: ActionRef[] } {
  const lines = text.split('\n');
  const kept = lines.filter((line) => !line.trimStart().startsWith(PREFIX));
  const last = lines.filter((line) => line.trimStart().startsWith(PREFIX)).at(-1);
  const ids = (last ?? '').slice(last ? last.indexOf(PREFIX) + PREFIX.length : 0).split(',');
  const actions: ActionRef[] = [];
  for (const raw of ids) {
    const ref = resolve(raw.trim(), gameIds);
    if (!ref || actions.some((a) => a.id === ref.id)) continue;
    actions.push(ref);
    if (actions.length === MAX_ACTIONS) break;
  }
  return { text: kept.join('\n').trim(), actions };
}

/** Prompt text telling the model how to name actions. Append it to a chat system prompt. */
export function actionsInstruction(): string {
  const options = (Object.keys(ACTIONS) as ActionId[]).map((id) => `${id} (${ACTIONS[id].label})`).join(', ');
  return (
    'If one of these actions helps the player most, end your reply with one line `ACTIONS: id1,id2` ' +
    `naming at most 2 ids. Allowed ids: ${options}, and review/{game_id} for one game's review. ` +
    'Use no other ids. Otherwise leave the line out.'
  );
}
