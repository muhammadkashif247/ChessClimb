import { DrillQuestion } from '@/components/DrillQuestion';
import { Page, PageHeader } from '@/components/ui';

export default function DrillPage() {
  return (
    <Page>
      <PageHeader title="Safety drill" subtitle="Before each move, ask what your opponent’s last move attacks." />
      <DrillQuestion />
    </Page>
  );
}
