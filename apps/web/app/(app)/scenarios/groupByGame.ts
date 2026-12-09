import type { ScenarioItem } from '@/lib/types/scenarios';

export type GameGroup = {
  gameId: string;
  opp: string;
  endTime: string;
  result: string;
  items: ScenarioItem[];
};

const RESULT_WORD: Record<string, string> = { win: 'Won', loss: 'Lost', draw: 'Draw' };

export function resultWord(result: string): string {
  return RESULT_WORD[result] ?? result;
}

// Scenarios from every theme, grouped by game: newest game first, moves in order within a game.
export function groupByGame(items: ScenarioItem[]): GameGroup[] {
  const byGame = new Map<string, GameGroup>();
  for (const item of items) {
    let group = byGame.get(item.game_id);
    if (!group) {
      group = { gameId: item.game_id, opp: item.opp_username, endTime: item.end_time, result: item.result, items: [] };
      byGame.set(item.game_id, group);
    }
    group.items.push(item);
  }
  return [...byGame.values()]
    .map((group) => ({ ...group, items: [...group.items].sort((a, b) => a.move_number - b.move_number) }))
    .sort((a, b) => Date.parse(b.endTime) - Date.parse(a.endTime));
}
