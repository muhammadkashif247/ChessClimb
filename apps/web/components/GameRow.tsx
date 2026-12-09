import Link from 'next/link';
import { formatDate } from '@/lib/format';
import { tagLabel } from '@/lib/labels';
import { tidyOpeningName } from '@/lib/opening-name';
import type { GameSummary } from '@/lib/types';

const RESULT_WORD: Partial<Record<string, string>> = { win: 'Won', loss: 'Lost', draw: 'Draw' };
const RESULT_TONE: Partial<Record<string, string>> = {
  win: 'text-accent',
  loss: 'text-danger',
  draw: 'text-subtle',
};

function count(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

// Right column: accuracy and error counts for an analysed game, a Review chip otherwise.
function Analysis({ game }: { game: GameSummary }) {
  if (game.accuracy == null) {
    return <span className="btn px-3 py-1 text-sm">Review</span>;
  }
  const errors =
    game.mistakes === 0 && game.blunders === 0
      ? 'No mistakes'
      : `${count(game.mistakes, 'mistake')} · ${count(game.blunders, 'blunder')}`;
  return (
    <div className="flex shrink-0 flex-col items-end gap-0.5 text-right text-sm">
      <p className="font-semibold">Accuracy {Math.round(game.accuracy)}</p>
      <p className="text-subtle">{errors}</p>
      {!game.reviewed && (
        <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-bold text-accent">New</span>
      )}
    </div>
  );
}

// One game in the list. The whole card links to its review page.
export function GameRow({ game }: { game: GameSummary }) {
  return (
    <li>
      <Link href={`/review/${game.id}`} className="card flex flex-col gap-2 hover:border-accent">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="font-semibold">
              <span className={RESULT_TONE[game.result] ?? 'text-subtle'}>
                {RESULT_WORD[game.result] ?? game.result}
              </span>{' '}
              vs {game.opp_username} ({game.opp_rating}){' '}
              <time dateTime={game.end_time} className="font-normal text-subtle">
                · {formatDate(game.end_time, new Date())}
              </time>
            </p>
            <p className="text-sm text-subtle">
              {game.time_class} · you played {game.color === 'white' ? 'White' : 'Black'} ·{' '}
              {game.opening ? tidyOpeningName(game.opening) : 'Opening unknown'}
            </p>
          </div>
          <Analysis game={game} />
        </div>
        {game.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {game.tags.map((tag) => (
              <span key={tag} className="rounded-full border border-line px-2 py-0.5 text-xs">
                {tagLabel(tag)}
              </span>
            ))}
          </div>
        )}
      </Link>
    </li>
  );
}
