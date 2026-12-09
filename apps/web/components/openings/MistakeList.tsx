import { tidyOpeningName } from '@/lib/opening-name';
import type { OpeningMistake } from '@/lib/types/openings-mine';

// "Where you go wrong": each repeated mistake, with a link down to the drill.
export function MistakeList({ mistakes }: { mistakes: OpeningMistake[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {mistakes.map((m) => {
        const opening = tidyOpeningName(m.opening ?? 'Unnamed opening');
        const games = m.count === 1 ? '1 game' : `${m.count} games`;
        return (
          <li key={m.id} className="card flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p>{`${opening}: you played ${m.played_san} in ${games}`}</p>
            <a href="#drill" className="w-fit font-semibold text-accent underline underline-offset-4">
              Practise
            </a>
          </li>
        );
      })}
    </ul>
  );
}
