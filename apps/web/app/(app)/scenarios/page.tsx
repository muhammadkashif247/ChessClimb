import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { loadOrNull } from '@/lib/load';
import { BEST_STATUS_LABELS, objectiveLabel } from '@/lib/training-labels';
import type { ScenariosResponse } from '@/lib/types';
import { Disclosure, EmptyState, ListRow, Page, PageHeader, Section } from '@/components/ui';
import { groupByGame, resultWord, type GameGroup } from './groupByGame';

// Games shown up front; older ones wait behind a Disclosure (at most three sections visible).
const VISIBLE_GAMES = 3;

function GameBlock({ game }: { game: GameGroup }) {
  return (
    <Section title={`vs ${game.opp} · ${formatDate(game.endTime)} · ${resultWord(game.result)}`}>
      <ul className="flex flex-col divide-y divide-line">
        {game.items.map((item) => (
          <li key={item.id}>
            <ListRow
              href={`/scenarios/run/${item.id}`}
              title={`Move ${item.move_number}: ${objectiveLabel(item.objective)}`}
              meta={BEST_STATUS_LABELS[item.best_status] ?? item.best_status}
            />
          </li>
        ))}
      </ul>
    </Section>
  );
}

export default async function ScenariosPage() {
  const data = await loadOrNull(api<ScenariosResponse>('/scenarios'));
  const games = groupByGame(data?.groups.flatMap((group) => group.items) ?? []);
  const older = games.slice(VISIBLE_GAMES);

  return (
    <Page>
      <PageHeader title="Game scenarios" subtitle="Replay the critical moments from your games against the computer." />
      {games.length === 0 ? (
        <EmptyState title="No scenarios yet. Sync and analyse more games to find them." />
      ) : (
        <>
          {games.slice(0, VISIBLE_GAMES).map((game) => (
            <GameBlock key={game.gameId} game={game} />
          ))}
          {older.length > 0 && (
            <Disclosure summary={`Older games (${older.length})`}>
              {older.map((game) => (
                <GameBlock key={game.gameId} game={game} />
              ))}
            </Disclosure>
          )}
        </>
      )}
    </Page>
  );
}
