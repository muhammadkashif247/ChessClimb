import type { OpeningMistake } from '@/lib/types/openings-mine';

// "Where you go wrong": each repeated mistake, with a link down to the drill.
export function MistakeList({ mistakes }: { mistakes: OpeningMistake[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {mistakes.map((m) => (
        <li key={m.id} className="card flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p>{`${m.opening ?? 'Unnamed opening'}: you played ${m.played_san} (${m.count}× in your games)`}</p>
          <a href="#drill" className="w-fit font-semibold text-accent underline underline-offset-4">
            Practise
          </a>
        </li>
      ))}
    </ul>
  );
}
