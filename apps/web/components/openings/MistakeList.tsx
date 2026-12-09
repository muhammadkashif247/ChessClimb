import { tidyOpeningName } from '@/lib/opening-name';
import type { OpeningMistake } from '@/lib/types/openings-mine';
import { Button, ListRow } from '@/components/ui';

// "Where you go wrong": each repeated mistake, with a button down to the drill.
export function MistakeList({ mistakes }: { mistakes: OpeningMistake[] }) {
  return (
    <ul className="flex flex-col divide-y divide-line">
      {mistakes.map((m) => {
        const opening = tidyOpeningName(m.opening ?? 'Unnamed opening');
        const games = m.count === 1 ? '1 game' : `${m.count} games`;
        return (
          <li key={m.id}>
            <ListRow
              title={`${opening}: you played ${m.played_san} in ${games}`}
              trailing={
                <Button variant="ghost" href="#drill">
                  Practice
                </Button>
              }
            />
          </li>
        );
      })}
    </ul>
  );
}
