import { Badge, ListRow } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { RESULT_LABELS } from '@/lib/labels';
import type { GameSummary } from '@/lib/types';

const RESULT_DOT: Partial<Record<string, string>> = {
  win: 'bg-accent',
  loss: 'bg-danger',
  draw: 'bg-faint',
};

// Trailing side: accuracy for an analysed game, a Review badge otherwise, plus New until the game is reviewed.
function Trailing({ game }: { game: GameSummary }) {
  if (game.accuracy == null) return <Badge tone="accent">Review</Badge>;
  return (
    <>
      <span className="font-semibold text-ink">Accuracy {Math.round(game.accuracy)}</span>
      {!game.reviewed && <Badge tone="accent">New</Badge>}
    </>
  );
}

// One game in the list: result dot, "vs {opponent}", the date. The whole row links to its review.
export function GameRow({ game }: { game: GameSummary }) {
  return (
    <li>
      <ListRow
        href={`/review/${game.id}`}
        leading={
          <>
            <span aria-hidden="true" className={`inline-block size-2.5 shrink-0 rounded-full ${RESULT_DOT[game.result] ?? 'bg-line-strong'}`} />
            <span className="sr-only">{RESULT_LABELS[game.result] ?? game.result}</span>
          </>
        }
        title={`vs ${game.opp_username}`}
        meta={<time dateTime={game.end_time}>{formatDate(game.end_time, new Date())}</time>}
        trailing={<Trailing game={game} />}
      />
    </li>
  );
}
