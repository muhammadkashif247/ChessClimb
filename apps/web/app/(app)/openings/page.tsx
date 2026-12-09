import type { ReactNode } from 'react';
import { MistakeDrill } from '@/components/openings/MistakeDrill';
import { MistakeList } from '@/components/openings/MistakeList';
import { OpeningsTable } from '@/components/openings/OpeningsTable';
import { api, ApiError } from '@/lib/api';
import { loadOrNull } from '@/lib/load';
import type { OpeningsMineResponse } from '@/lib/types/openings-mine';
import { Disclosure, EmptyState, Notice, Page, PageHeader, Section } from '@/components/ui';

export default async function OpeningsPage() {
  let data: OpeningsMineResponse | null = null;
  try {
    data = await loadOrNull(api<OpeningsMineResponse>('/openings/mine'));
  } catch (err) {
    if (!(err instanceof ApiError)) throw err;
    return (
      <Shell>
        <Notice tone="error">Your openings could not load. Try again later.</Notice>
      </Shell>
    );
  }

  if (!data) {
    return (
      <Shell>
        <EmptyState title="Sync games to see your openings." />
      </Shell>
    );
  }

  // Only repeated mistakes (in two or more games) are listed; single ones sit under "One-offs".
  const repeated = data.mistakes.filter((m) => m.count >= 2);
  const oneOffs = data.mistakes.filter((m) => m.count < 2);

  return (
    <Shell>
      <Section title="What you play">
        {data.openings.length === 0 ? <EmptyState title="Sync games to see your openings." /> : <OpeningsTable rows={data.openings} />}
      </Section>

      <Section title="Where you go wrong">
        {repeated.length > 0 ? (
          <MistakeList mistakes={repeated} />
        ) : (
          <>
            <p className="text-subtle">No repeated opening mistakes in your last 100 games. Nice.</p>
            {oneOffs.length > 0 && (
              <Disclosure summary="One-offs">
                <MistakeList mistakes={oneOffs} />
              </Disclosure>
            )}
          </>
        )}
      </Section>

      {data.mistakes.length > 0 && (
        <div id="drill">
          <Section title="Drill these positions">
            <MistakeDrill mistakes={data.mistakes} />
          </Section>
        </div>
      )}
    </Shell>
  );
}

// Shared frame: the title and subtitle on every state.
function Shell({ children }: { children: ReactNode }) {
  return (
    <Page>
      <PageHeader title="Your openings" subtitle="Built from your last 100 games." />
      {children}
    </Page>
  );
}
