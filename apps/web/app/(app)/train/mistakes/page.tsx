import { MistakesSession } from '@/components/mistakes/MistakesSession';
import { Page, PageHeader } from '@/components/ui';

export default function MistakesPage() {
  return (
    <Page>
      <PageHeader title="Fix your mistakes" subtitle="Replay five positions you got wrong, then name the habit that would have saved you." />
      <MistakesSession />
    </Page>
  );
}
