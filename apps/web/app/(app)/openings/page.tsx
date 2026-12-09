import type { ReactNode } from 'react';
import { MistakeDrill } from '@/components/openings/MistakeDrill';
import { MistakeList } from '@/components/openings/MistakeList';
import { OpeningsTable } from '@/components/openings/OpeningsTable';
import { api, ApiError } from '@/lib/api';
import { loadOrNull } from '@/lib/load';
import type { OpeningsMineResponse } from '@/lib/types/openings-mine';

export default async function Page() {
  let data: OpeningsMineResponse | null = null;
  try {
    data = await loadOrNull(api<OpeningsMineResponse>('/openings/mine'));
  } catch (err) {
    if (!(err instanceof ApiError)) throw err;
    return (
      <Shell>
        <div role="alert" className="card">
          Your openings could not load. Try again later.
        </div>
      </Shell>
    );
  }

  if (!data) {
    return (
      <Shell>
        <p className="card text-subtle">Sync games to see your openings.</p>
      </Shell>
    );
  }

  // Only repeated mistakes (in two or more games) are listed; single ones sit under "One-offs".
  const repeated = data.mistakes.filter((m) => m.count >= 2);
  const oneOffs = data.mistakes.filter((m) => m.count < 2);

  return (
    <Shell>
      <section aria-labelledby="play-title" className="flex flex-col gap-3">
        <h2 id="play-title" className="text-lg font-semibold">
          What you play
        </h2>
        {data.openings.length === 0 ? (
          <p className="text-subtle">Sync games to see your openings.</p>
        ) : (
          <OpeningsTable rows={data.openings} />
        )}
      </section>

      <section aria-labelledby="wrong-title" className="flex flex-col gap-3">
        <h2 id="wrong-title" className="text-lg font-semibold">
          Where you go wrong
        </h2>
        {repeated.length > 0 ? (
          <MistakeList mistakes={repeated} />
        ) : (
          <>
            <p className="text-subtle">No repeated opening mistakes in your last 100 games. Nice.</p>
            {oneOffs.length > 0 && (
              <details className="card">
                <summary className="cursor-pointer font-semibold">One-offs</summary>
                <div className="mt-3">
                  <MistakeList mistakes={oneOffs} />
                </div>
              </details>
            )}
          </>
        )}
      </section>

      {data.mistakes.length > 0 && (
        <section id="drill" aria-labelledby="drill-title" className="flex flex-col gap-3">
          <h2 id="drill-title" className="text-lg font-semibold">
            Drill these positions
          </h2>
          <MistakeDrill mistakes={data.mistakes} />
        </section>
      )}
    </Shell>
  );
}

// Shared frame: the title and subtitle on every state.
function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Your openings</h1>
        <p className="text-subtle">Built from your last 100 games.</p>
      </header>
      {children}
    </div>
  );
}
