import { PuzzleTrainer } from '@/components/PuzzleTrainer';
import { Button, Page, PageHeader } from '@/components/ui';

export default function PracticePage() {
  return (
    <Page>
      <PageHeader
        title="Puzzle practice"
        subtitle="Extra puzzles from other players’ games, picked for your weak themes. Not from your games."
        action={
          <Button variant="ghost" href="/puzzles/rush" className="self-end sm:self-auto">
            Timed puzzles
          </Button>
        }
      />
      <PuzzleTrainer source="library" />
    </Page>
  );
}
