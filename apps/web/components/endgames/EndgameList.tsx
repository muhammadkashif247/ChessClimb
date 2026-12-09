'use client';

import { useEffect, useState } from 'react';
import { formatDate } from '@/lib/format';
import type { Endgame } from '@/lib/types/endgames';
import { Badge, Disclosure, EmptyState, ListRow, Section } from '@/components/ui';
import { loadDone } from './doneStore';
import { GOAL_LABEL } from './labels';

type GameGroup = { gameId: string; opp: string; endTime: string; items: Endgame[] };

// Games shown up front; older ones wait behind a Disclosure (at most three sections visible).
const VISIBLE_GAMES = 3;

// One group per game, newest game first; positions in game order within a group.
function groupByGame(items: Endgame[]): GameGroup[] {
  const byGame = new Map<string, GameGroup>();
  for (const e of items) {
    let group = byGame.get(e.game_id);
    if (!group) {
      group = { gameId: e.game_id, opp: e.opp_username, endTime: e.end_time, items: [] };
      byGame.set(e.game_id, group);
    }
    group.items.push(e);
  }
  return [...byGame.values()]
    .map((g) => ({ ...g, items: [...g.items].sort((a, b) => a.ply - b.ply) }))
    .sort((a, b) => Date.parse(b.endTime) - Date.parse(a.endTime));
}

function GameBlock({ game, done }: { game: GameGroup; done: string[] }) {
  return (
    <Section title={`vs ${game.opp} · ${formatDate(game.endTime)}`}>
      <ul className="flex flex-col divide-y divide-line">
        {game.items.map((e) => (
          <li key={e.id}>
            <ListRow
              href={`/endgames/${e.id}`}
              title={`Move ${Math.floor(e.ply / 2) + 1}: ${GOAL_LABEL[e.goal]}`}
              meta={`You played ${e.played_san}`}
              trailing={done.includes(e.id) ? <Badge tone="accent">Done</Badge> : undefined}
            />
          </li>
        ))}
      </ul>
    </Section>
  );
}

// The user's endgames, grouped by game. A Done badge marks the ones already passed on this device.
export function EndgameList({ items }: { items: Endgame[] }) {
  const [done, setDone] = useState<string[]>([]);

  useEffect(() => {
    setDone(loadDone());
  }, []);

  if (items.length === 0) {
    return <EmptyState title="No endgame mistakes in your last 100 games. Nice." />;
  }

  const games = groupByGame(items);
  const older = games.slice(VISIBLE_GAMES);
  return (
    <div className="flex flex-col gap-6">
      {games.slice(0, VISIBLE_GAMES).map((game) => (
        <GameBlock key={game.gameId} game={game} done={done} />
      ))}
      {older.length > 0 && (
        <Disclosure summary={`Older games (${older.length})`}>
          {older.map((game) => (
            <GameBlock key={game.gameId} game={game} done={done} />
          ))}
        </Disclosure>
      )}
    </div>
  );
}
