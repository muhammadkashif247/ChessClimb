import { EndgameList } from '@/components/endgames/EndgameList';
import { Notice, Page, PageHeader } from '@/components/ui';
import { loadEndgames } from './load';

export default async function EndgamesPage() {
  const items = await loadEndgames();

  return (
    <Page>
      <PageHeader title="Endgames" subtitle="Positions from your last 100 games where a stronger move was available." />
      {items === null ? <Notice tone="error">Could not load your endgames. Try again in a moment.</Notice> : <EndgameList items={items} />}
    </Page>
  );
}
