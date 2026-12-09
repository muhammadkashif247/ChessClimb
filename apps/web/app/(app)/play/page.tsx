import { PlayClient } from '@/components/play/PlayClient';
import { api } from '@/lib/api';
import { loadOrNull } from '@/lib/load';
import type { LadderResponse } from '@/lib/types';
import { Page, PageHeader } from '@/components/ui';

// The rating from the ladder sets the default strength. Without one, the setup uses 800.
export default async function PlayPage() {
  const ladder = await loadOrNull(api<LadderResponse>('/ladder'));
  return (
    <Page>
      <PageHeader title="Play the computer" subtitle="A quick game against the computer, at the strength you pick." />
      <PlayClient defaultRating={ladder?.rating ?? null} />
    </Page>
  );
}
