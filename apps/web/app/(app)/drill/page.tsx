import { DrillQuestion } from '@/components/DrillQuestion';
import { Page, PageHeader } from '@/components/ui';

export default function DrillPage() {
  return (
    <Page>
      <PageHeader title="Blunder check" subtitle="Before each move, ask what your opponent’s last move attacks." />
      <DrillQuestion />
    </Page>
  );
}
