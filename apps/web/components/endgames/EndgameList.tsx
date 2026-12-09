'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { formatDate } from '@/lib/format';
import type { Endgame } from '@/lib/types/endgames';
import { loadDone } from './doneStore';
import { GOAL_LABEL } from './labels';

type GameGroup = { gameId: string; opp: string; endTime: string; items: Endgame[] };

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

// The user's endgames, grouped by game. A check mark shows the ones already passed on this device.
export function EndgameList({ items }: { items: Endgame[] }) {
  const [done, setDone] = useState<string[]>([]);

  useEffect(() => {
    setDone(loadDone());
  }, []);

  if (items.length === 0) {
    return <p className="card text-subtle">No endgame mistakes in your last 100 games. Nice.</p>;
  }

  return (
    <div className="flex flex-col gap-6">
      {groupByGame(items).map((game) => (
        <section key={game.gameId} aria-labelledby={`game-${game.gameId}`} className="flex flex-col gap-3">
          <h2 id={`game-${game.gameId}`} className="text-lg font-semibold">
            {`vs ${game.opp} · ${formatDate(game.endTime)}`}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {game.items.map((e) => {
              const passed = done.includes(e.id);
              return (
                <li key={e.id}>
                  <Link href={`/endgames/${e.id}`} className="card-raised flex min-h-14 items-center justify-between gap-3">
                    <span className="flex flex-col gap-1">
                      <span className="font-semibold">{`Move ${Math.floor(e.ply / 2) + 1}: ${GOAL_LABEL[e.goal]}`}</span>
                      <span className="text-sm text-subtle">{`You played ${e.played_san}`}</span>
                    </span>
                    {passed && (
                      <span className="flex items-center gap-1 font-bold text-accent">
                        <span aria-hidden="true">✓</span>
                        <span className="sr-only">Done</span>
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
