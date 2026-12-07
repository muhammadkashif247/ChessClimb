import Link from 'next/link';
import { api } from '@/lib/api';
import { loadOrNull } from '@/lib/load';
import { BEST_STATUS_LABELS, objectiveLabel } from '@/lib/training-labels';
import type { ScenariosResponse } from '@/lib/types';

export default async function Page() {
  const data = await loadOrNull(api<ScenariosResponse>('/scenarios'));
  const groups = data?.groups ?? [];

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Game scenarios</h1>
        <p className="text-subtle">Replay the critical moments from your games against the engine.</p>
      </header>

      {groups.length === 0 ? (
        <p className="card text-subtle">No scenarios yet. Sync and analyse more games to find them.</p>
      ) : (
        groups.map((group) => (
          <section key={group.theme} aria-labelledby={`theme-${group.theme}`} className="flex flex-col gap-3">
            <h2 id={`theme-${group.theme}`} className="text-lg font-semibold">
              {group.title}
            </h2>
            <ul className="flex flex-col gap-3">
              {group.items.map((item) => (
                <li key={item.id}>
                  <Link href={`/scenarios/run/${item.id}`} className="card flex flex-col gap-1 hover:border-accent">
                    <span className="font-semibold">
                      {objectiveLabel(item.objective)} vs {item.opp_username}
                    </span>
                    <span className="text-sm text-subtle">
                      Move {item.move_number} · {BEST_STATUS_LABELS[item.best_status] ?? item.best_status}
                    </span>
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
