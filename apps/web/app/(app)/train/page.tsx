import { api } from '@/lib/api';
import { loadOrNull } from '@/lib/load';
import type { Progress } from '@/lib/types/progress';
import { Button, ListRow, Page, PageHeader, Section } from '@/components/ui';

type Item = { href: string; title: string; meta: string };

const FROM_GAMES: Item[] = [
  { href: '/puzzles', title: 'Puzzles from your games', meta: 'Positions where a stronger move was available' },
  { href: '/scenarios', title: 'Positions to hold', meta: 'Replay critical moments from your games' },
  { href: '/endgames', title: 'Endgames', meta: 'Endgames you could have won or drawn' },
  { href: '/openings', title: 'Openings', meta: 'Your openings and the mistakes you repeat in them' },
  { href: '/drill', title: 'Blunder check', meta: 'Check what your opponent threatens before you move' },
];

const MORE: Item[] = [
  { href: '/practice', title: 'Puzzle practice', meta: 'Extra puzzles from other players’ games' },
  { href: '/puzzles/rush', title: 'Timed puzzles', meta: 'Solve as many as you can before the clock runs out' },
  { href: '/vision', title: 'Board vision', meta: 'Name squares as fast as you can' },
  { href: '/play', title: 'Play the computer', meta: 'A quick game at the strength you pick' },
];

export default async function TrainPage() {
  const progress = await loadOrNull(api<Progress>('/progress'));
  const due = progress?.mistakes_due ?? 0;
  return (
    <Page>
      <PageHeader title="Train" subtitle="Practice your own mistakes, then drills and extra puzzles." />
      <Section title="Fix your mistakes">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-subtle">{due > 0 ? `${due} to review` : 'All clear'}</p>
          <Button variant="primary" href="/train/mistakes">
            Start
          </Button>
        </div>
      </Section>
      <Section title="From your games">
        <ul className="flex flex-col divide-y divide-line">
          {FROM_GAMES.map((item) => (
            <li key={item.href}>
              <ListRow href={item.href} title={item.title} meta={item.meta} />
            </li>
          ))}
        </ul>
      </Section>
      <Section title="More practice">
        <ul className="flex flex-col divide-y divide-line">
          {MORE.map((item) => (
            <li key={item.href}>
              <ListRow href={item.href} title={item.title} meta={item.meta} />
            </li>
          ))}
        </ul>
      </Section>
    </Page>
  );
}
