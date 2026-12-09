import { VisionTrainer } from '@/components/VisionTrainer';
import { Page, PageHeader } from '@/components/ui';

export default function VisionPage() {
  return (
    <Page>
      <PageHeader title="Board vision" subtitle="The board is empty. Click the named square, or type the highlighted one." />
      <VisionTrainer />
    </Page>
  );
}
