import { RushClient } from '@/components/rush/RushClient';
import { Page, PageHeader } from '@/components/ui';

export default function RushPage() {
  return (
    <Page>
      <PageHeader title="Timed puzzles" subtitle="Puzzles from other players’ games." />
      <RushClient />
    </Page>
  );
}
