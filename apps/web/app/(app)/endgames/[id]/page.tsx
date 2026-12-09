import { EndgamePlayer } from '@/components/endgames/EndgamePlayer';
import { GOAL_LABEL } from '@/components/endgames/labels';
import { Button, EmptyState, Notice, Page, PageHeader } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { loadEndgames } from '../load';

export default async function EndgamePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const items = await loadEndgames();
  const endgame = items?.find((e) => e.id === id);

  return (
    <Page>
      <Button variant="ghost" href="/endgames" className="w-fit">
        All endgames
      </Button>
      {items === null ? (
        <Notice tone="error">Could not load this endgame. Try again in a moment.</Notice>
      ) : !endgame ? (
        <EmptyState
          title="This endgame is not in your last 100 games."
          action={
            <Button variant="ghost" href="/endgames">
              Back to your endgames
            </Button>
          }
        />
      ) : (
        <>
          <PageHeader
            title={GOAL_LABEL[endgame.goal]}
            subtitle={`You played ${endgame.played_san} vs ${endgame.opp_username} on ${formatDate(endgame.end_time)}.`}
          />
          <EndgamePlayer endgame={endgame} />
        </>
      )}
    </Page>
  );
}
