import { notFound } from 'next/navigation';
import { api } from '@/lib/api';
import { isChessComUrl } from '@/lib/chesscom-url';
import { formatDate } from '@/lib/format';
import { RESULT_LABELS } from '@/lib/labels';
import { loadOrNull } from '@/lib/load';
import type { GameDetail } from '@/lib/types';
import { ReviewView } from './ReviewView';

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const game = await loadOrNull(api<GameDetail>(`/games/${encodeURIComponent(id)}`));
  if (!game) notFound();

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Game vs {game.opp_username}</h1>
        <p className="text-subtle">
          {formatDate(game.end_time)} · {game.time_class} · as {game.color} ·{' '}
          {RESULT_LABELS[game.result] ?? game.result}
        </p>
        {isChessComUrl(game.url) ? (
          <a
            href={game.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center w-fit font-semibold text-accent underline underline-offset-4"
          >
            View on chess.com (opens in a new tab)
          </a>
        ) : (
          <p className="text-subtle">Game on chess.com</p>
        )}
      </header>
      {game.analysis.length === 0 && (
        <p className="text-subtle">This game is not analysed yet. You can still step through the moves.</p>
      )}
      <ReviewView game={game} />
    </div>
  );
}
