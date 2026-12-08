import Link from 'next/link';
import { EndgamePlayer } from '@/components/endgames/EndgamePlayer';
import { GOAL_LABEL } from '@/components/endgames/labels';
import { formatDate } from '@/lib/format';
import { loadEndgames } from '../load';

export default async function EndgamePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const items = await loadEndgames();
  const endgame = items?.find((e) => e.id === id);

  return (
    <div className="flex flex-col gap-6">
      <Link href="/endgames" className="w-fit font-semibold text-accent underline underline-offset-4">
        All endgames
      </Link>
      {items === null ? (
        <p role="alert" className="card">
          Could not load this endgame. Try again in a moment.
        </p>
      ) : !endgame ? (
        <section className="card flex flex-col gap-2">
          <p>This endgame is not in your last 100 games.</p>
          <Link href="/endgames" className="w-fit font-semibold text-accent underline underline-offset-4">
            Back to your endgames
          </Link>
        </section>
      ) : (
        <>
          <header className="flex flex-col gap-1">
            <h1 className="text-2xl font-bold">{GOAL_LABEL[endgame.goal]}</h1>
            <p className="text-subtle">
              You played {endgame.played_san} vs {endgame.opp_username} on {formatDate(endgame.end_time)}.
            </p>
          </header>
          <EndgamePlayer endgame={endgame} />
        </>
      )}
    </div>
  );
}
