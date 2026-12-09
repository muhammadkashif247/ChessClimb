'use client';

import { PageSkeleton } from '@/components/PageSkeleton';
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
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Game vs {opponent.username}</h1>
        <p className="text-subtle">
          {formatDate(game.end_time)} · as {game.color} · {RESULT_LABELS[game.result] ?? game.result}
        </p>
        {isChessComUrl(game.url) ? (
          <a
            href={game.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 w-fit items-center font-semibold text-accent underline underline-offset-4"
          >
            View on chess.com (opens in a new tab)
          </a>
        ) : (
          <p className="text-subtle">Game on chess.com</p>
        )}
      </header>
      {analysis.complete ? (
        <ReviewView analysis={analysis} initialPly={initialPly} />
      ) : (
        <AnalysingSkeleton done={analysis.evals.length} total={analysis.fens.length} />
      )}
    </div>
  );
}
