import Link from 'next/link';
import { formatDate } from '@/lib/format';
import { RESULT_LABELS, tagLabel } from '@/lib/labels';
import type { GameSummary } from '@/lib/types';

const RESULT_TONE: Partial<Record<string, string>> = {
  win: 'text-accent',
  loss: 'text-danger',
  draw: 'text-subtle',
};

// One game in the list. The whole card links to its review page.
export function GameRow({ game }: { game: GameSummary }) {
  return (
    <li>
      <Link href={`/review/${game.id}`} className="card flex flex-col gap-2 hover:border-accent">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-semibold">
            <span className={RESULT_TONE[game.result] ?? 'text-subtle'}>
              {RESULT_LABELS[game.result] ?? game.result}
            </span>{' '}
            vs {game.opp_username} ({game.opp_rating})
          </p>
          <time dateTime={game.end_time} className="shrink-0 text-sm text-subtle">
            {formatDate(game.end_time)}
          </time>
        </div>
        <p className="text-sm text-subtle">
          {game.time_class} · as {game.color} ({game.my_rating}) · {game.opening ?? 'Opening unknown'}
        </p>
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
