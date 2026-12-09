import { parsePly } from '@/lib/review/ply-param';
import { LiveReview } from './LiveReview';

// The game is loaded in the browser (GET /games/{id}/moves), so the page itself has no data to fetch.
// ?ply=N opens the review in step mode at that position.
export default async function ReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ply?: string | string[] }>;
}) {
  const { id } = await params;
  const { ply } = await searchParams;
  return <LiveReview key={id} gameId={id} initialPly={parsePly(ply)} />;
}
