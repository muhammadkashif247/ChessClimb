'use client';

import { PageSkeleton } from '@/components/PageSkeleton';
import { ProgressBar } from '@/components/ProgressBar';
import { ReviewError } from '@/app/(app)/review/[id]/ReviewError';
import { ReviewView } from '@/app/(app)/review/[id]/ReviewView';
import { formatDate } from '@/lib/format';
import { RESULT_LABELS } from '@/lib/labels';
import { scoreOfResult, type Result } from '@/lib/play/game';
import type { LastGame } from '@/lib/play/storage';
import { useLocalReview } from '@/lib/review/useLocalReview';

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

// The review of the game just played. Same view as a chess.com game, analysed in this tab.
export function LocalReview({ game }: { game: LastGame }) {
  const { state, retry } = useLocalReview(game, 'local:' + game.started_at);
  if (state.status === 'loading') return <PageSkeleton label="Loading game review" heights={[560, 200, 300]} />;
  if (state.status === 'error') return <ReviewError reason={state.reason} url={state.url} onRetry={retry} />;

  const { analysis } = state;
  const opponent = game.color === 'white' ? game.black : game.white;
  const score = scoreOfResult(game.result as Result, game.color);
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Game vs {opponent.username}</h1>
        <p className="text-subtle">
          {formatDate(game.end_time)} · as {game.color} · {RESULT_LABELS[score] ?? score}
        </p>
        <p className="text-subtle">Played on this device. Nothing was sent to chess.com.</p>
      </header>
      {!analysis.complete && <AnalysingBar done={analysis.evals.length} total={analysis.fens.length} />}
      <ReviewView analysis={analysis} />
    </div>
  );
}
