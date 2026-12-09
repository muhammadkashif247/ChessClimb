import { formatScore } from '@/lib/format';
import type { AllGames, ResultCounts } from '@/lib/types';

type Row = { name: string; games: number } & ResultCounts;

function rows(counts: Record<string, ResultCounts & { games?: number }>): Row[] {
  return Object.entries(counts)
    .map(([name, c]) => ({ name, win: c.win, loss: c.loss, draw: c.draw, games: c.win + c.loss + c.draw }))
    .filter((r) => r.games > 0)
    .sort((a, b) => b.games - a.games);
}

function ResultTable({ caption, data }: { caption: string; data: Row[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[320px] text-left text-sm">
        <caption className="mb-2 text-left font-semibold">{caption}</caption>
        <thead className="text-subtle">
          <tr>
            <th scope="col" className="py-2 pr-3 font-semibold">
              Group
            </th>
            <th scope="col" className="py-2 pr-3 text-right font-semibold">
              Games
            </th>
            <th scope="col" className="py-2 pr-3 text-right font-semibold">
              Wins / losses / draws
            </th>
            <th scope="col" className="py-2 text-right font-semibold">
              Score
            </th>
          </tr>
        </thead>
        <tbody>
          {data.map((r) => (
            <tr key={r.name} className="border-t border-line">
              <th scope="row" className="py-2 pr-3 text-left font-semibold capitalize">
                {r.name}
              </th>
              <td className="py-2 pr-3 text-right tabular-nums">{r.games}</td>
              <td className="py-2 pr-3 text-right tabular-nums">
                {r.win}/{r.loss}/{r.draw}
              </td>
              <td className="py-2 text-right tabular-nums">{formatScore(r)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Results by time control and by colour. Score counts a draw as half a win.
export function ResultsBreakdown({
  byTimeClass,
  byColor,
}: {
  byTimeClass: AllGames['by_time_class'];
  byColor: AllGames['by_color'];
}) {
  const timeRows = rows(byTimeClass);
  const colorRows = rows(byColor);
  if (timeRows.length === 0) return <p className="text-subtle">No games yet.</p>;
  return (
    <div className="flex flex-col gap-6">
      <ResultTable caption="By time control" data={timeRows} />
      <ResultTable caption="By colour" data={colorRows} />
    </div>
  );
}
