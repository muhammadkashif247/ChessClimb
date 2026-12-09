import { PuzzleTrainer } from '@/components/PuzzleTrainer';
import { Page, PageHeader } from '@/components/ui';

export default function PuzzlesPage() {
  return (
    <Page>
      <PageHeader title="Puzzles from your games" subtitle="Positions from your own games where a stronger move was available." />
      <PuzzleTrainer source="own" />
    </Page>
  );
}
