import { ScenarioPlayer } from '@/components/ScenarioPlayer';
import { Button, Page, PageHeader } from '@/components/ui';

export default async function ScenarioRunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Page>
      <Button variant="ghost" href="/scenarios" className="w-fit">
        All scenarios
      </Button>
      <PageHeader title="Game scenario" />
      <ScenarioPlayer scenarioId={id} />
    </Page>
  );
}
