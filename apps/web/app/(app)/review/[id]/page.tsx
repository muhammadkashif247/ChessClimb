import { LiveReview } from './LiveReview';

// The game is loaded in the browser (GET /games/{id}/moves), so the page itself has no data to fetch.
export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LiveReview key={id} gameId={id} />;
}
