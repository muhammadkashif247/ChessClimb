'use client';

import { PageSkeleton } from '@/components/PageSkeleton';
import { ProgressBar } from '@/components/ProgressBar';
import { isChessComUrl } from '@/lib/chesscom-url';
import { formatDate } from '@/lib/format';
import { RESULT_LABELS } from '@/lib/labels';
import { useLiveReview } from '@/lib/review/useLiveReview';
import { ReviewError } from './ReviewError';
import { ReviewView } from './ReviewView';

function AnalysingBar({ done, total }: { done: number; total: number }) {
  const percent = total === 0 ? 100 : (done / total) * 100;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-subtle">
        Analysing on this device: {done} of {total} positions. You can step through the game while it runs.
      </p>
      <ProgressBar percent={percent} label="Game analysis progress" />
    </div>
  );
}

export function LiveReview({ gameId }: { gameId: string }) {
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
      {!analysis.complete && <AnalysingBar done={analysis.evals.length} total={analysis.fens.length} />}
      <ReviewView analysis={analysis} />
    </div>
  );
}
