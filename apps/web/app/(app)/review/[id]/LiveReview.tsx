'use client';

import { PageSkeleton } from '@/components/PageSkeleton';
import { Button, Page, PageHeader } from '@/components/ui';
import { isChessComUrl } from '@/lib/chesscom-url';
import { formatDate } from '@/lib/format';
import { RESULT_LABELS } from '@/lib/labels';
import { useLiveReview } from '@/lib/review/useLiveReview';
import { AnalysingSkeleton } from './AnalysingSkeleton';
import { ReviewError } from './ReviewError';
import { ReviewView } from './ReviewView';

// initialPly comes from ?ply=N: the review opens in step mode at that position.
export function LiveReview({ gameId, initialPly }: { gameId: string; initialPly: number | null }) {
  const { state, retry } = useLiveReview(gameId);
  if (state.status === 'loading') return <PageSkeleton label="Loading game review" heights={[560, 200, 300]} />;
  if (state.status === 'error') return <ReviewError reason={state.reason} url={state.url} onRetry={retry} />;

  const { analysis } = state;
  const { game } = analysis;
  const opponent = game.color === 'white' ? game.black : game.white;
  return (
    <Page>
      <PageHeader
        title={`Game vs ${opponent.username}`}
        subtitle={`${formatDate(game.end_time)} · as ${game.color} · ${RESULT_LABELS[game.result] ?? game.result}`}
        action={
          isChessComUrl(game.url) ? (
            <Button href={game.url} external variant="ghost">
              View on chess.com
            </Button>
          ) : (
            <p className="text-subtle">Game on chess.com</p>
          )
        }
      />
      {analysis.complete ? (
        <ReviewView analysis={analysis} initialPly={initialPly} />
      ) : (
        <AnalysingSkeleton done={analysis.evals.length} total={analysis.fens.length} />
      )}
    </Page>
  );
}
