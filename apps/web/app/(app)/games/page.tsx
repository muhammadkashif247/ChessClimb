import Link from 'next/link';
import { GameRow } from '@/components/GameRow';
import { api } from '@/lib/api';
import type { GameFilter, GameSummary, Paged } from '@/lib/types';

const PER_PAGE = 20;
const FILTERS: { value: GameFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'losses', label: 'Losses' },
  { value: 'analysed', label: 'Analysed' },
];

// Unknown filter values fall back to "all", and bad page numbers fall back to page 1.
function parseFilter(raw: string | undefined): GameFilter {
  return FILTERS.some((f) => f.value === raw) ? (raw as GameFilter) : 'all';
}

function parsePage(raw: string | undefined): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

export default async function GamesPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; page?: string }>;
}) {
  const params = await searchParams;
  const filter = parseFilter(params.filter);
  const page = parsePage(params.page);
  const data = await api<Paged<GameSummary>>(`/games?filter=${filter}&page=${page}&per_page=${PER_PAGE}`);
  const lastPage = Math.max(1, Math.ceil(data.total / PER_PAGE));
  const pageHref = (p: number) => `/games?filter=${filter}&page=${p}`;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Your games</h1>
        <p className="text-subtle">Newest first. Tap a game to review it.</p>
      </div>

      <nav aria-label="Game filter" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f.value}
            href={`/games?filter=${f.value}`}
            aria-current={f.value === filter ? 'page' : undefined}
            className={`btn ${f.value === filter ? 'btn-primary' : ''}`}
          >
            {f.label}
          </Link>
        ))}
      </nav>

      {data.items.length === 0 ? (
        <p className="text-subtle">No games here yet.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {data.items.map((game) => (
            <GameRow key={game.id} game={game} />
          ))}
        </ul>
      )}

      <nav aria-label="Pages" className="flex items-center justify-between gap-3">
        {page > 1 ? (
          <Link href={pageHref(page - 1)} className="btn">
            Newer
          </Link>
        ) : (
          <span />
        )}
        <span className="text-sm text-subtle">
          Page {page} of {lastPage}
        </span>
        {page < lastPage ? (
          <Link href={pageHref(page + 1)} className="btn">
            Older
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </div>
  );
}
