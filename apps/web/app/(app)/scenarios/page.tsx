import Link from 'next/link';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { loadOrNull } from '@/lib/load';
import { BEST_STATUS_LABELS, objectiveLabel } from '@/lib/training-labels';
import type { ScenariosResponse } from '@/lib/types';
import { groupByGame, resultWord } from './groupByGame';

export default async function Page() {
  const data = await loadOrNull(api<ScenariosResponse>('/scenarios'));
  const games = groupByGame(data?.groups.flatMap((group) => group.items) ?? []);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Game scenarios</h1>
        <p className="text-subtle">Replay the critical moments from your games against the engine.</p>
      </header>

      {games.length === 0 ? (
        <p className="card text-subtle">No scenarios yet. Sync and analyse more games to find them.</p>
      ) : (
        games.map((game) => (
          <section key={game.gameId} aria-labelledby={`game-${game.gameId}`} className="flex flex-col gap-3">
            <h2 id={`game-${game.gameId}`} className="text-lg font-semibold">
              {`vs ${game.opp} · ${formatDate(game.endTime)} · ${resultWord(game.result)}`}
            </h2>
            <ul className="flex flex-col gap-3">
              {game.items.map((item) => (
                <li key={item.id}>
                  <Link href={`/scenarios/run/${item.id}`} className="card flex flex-col gap-1 hover:border-accent">
                    <span className="font-semibold">{`Move ${item.move_number}: ${objectiveLabel(item.objective)}`}</span>
                    <span className="text-sm text-subtle">{BEST_STATUS_LABELS[item.best_status] ?? item.best_status}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
