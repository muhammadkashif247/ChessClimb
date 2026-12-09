import Link from 'next/link';
import { api } from '@/lib/api';
import { loadOrNull } from '@/lib/load';
import type { Progress } from '@/lib/types/progress';

type Card = { href: string; title: string; text: string };

const OWN_CARDS: Card[] = [
  { href: '/puzzles', title: 'Your puzzles', text: 'Positions from your own games where Stockfish found a better move.' },
  { href: '/scenarios', title: 'Game scenarios', text: 'Replay critical moments from your games.' },
  { href: '/endgames', title: 'Your endgames', text: 'Endgames from your games that you could have won or drawn.' },
  { href: '/openings', title: 'Your openings', text: 'Your openings, and the mistakes you repeat in them.' },
  { href: '/drill', title: 'Safety drill', text: 'Check what your opponent threatens before you move.' },
];

const EXTRA_CARDS: Card[] = [
  { href: '/practice', title: 'Puzzle practice', text: 'Extra puzzles from other players\' games, for your weak themes.' },
  { href: '/puzzles/rush', title: 'Timed puzzles', text: 'Solve as many puzzles as you can before the clock runs out.' },
  { href: '/vision', title: 'Board vision', text: 'Name squares as fast as you can, on either side of the board.' },
  { href: '/play', title: 'Play the computer', text: 'A quick game against the engine, at the strength you pick.' },
];

function CardGrid({ cards }: { cards: Card[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((card) => (
        <li key={card.href}>
          <Link href={card.href} className="card flex h-full flex-col gap-2 hover:border-accent">
            <span className="text-lg font-semibold">{card.title}</span>
            <span className="text-subtle">{card.text}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default async function Page() {
  const progress = await loadOrNull(api<Progress>('/progress'));
  const due = progress?.mistakes_due ?? 0;
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Train</h1>
      <section aria-labelledby="mistakes-hero-title" className="card-hero flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="mistakes-hero-title" className="text-xl font-bold">
              Fix 5 of your mistakes
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-sm font-semibold tabular-nums ${due > 0 ? 'bg-danger-soft text-danger-edge' : 'bg-accent-soft text-accent'}`}
            >
              {due > 0 ? `${due} due` : 'All clear'}
            </span>
          </div>
          <p className="text-subtle">Revisit the positions you got wrong, then name the habit that would have saved you.</p>
        </div>
        <Link href="/train/mistakes" className="btn btn-primary w-full sm:w-fit">
          Start
        </Link>
      </section>
      <section aria-labelledby="own-train-title" className="flex flex-col gap-3">
        <h2 id="own-train-title" className="text-xl font-bold">
          From your games
        </h2>
        <CardGrid cards={OWN_CARDS} />
      </section>
      <section aria-labelledby="extra-train-title" className="flex flex-col gap-3">
        <h2 id="extra-train-title" className="text-xl font-bold">
          Extra practice (not from your games)
        </h2>
        <CardGrid cards={EXTRA_CARDS} />
      </section>
    </div>
  );
}
