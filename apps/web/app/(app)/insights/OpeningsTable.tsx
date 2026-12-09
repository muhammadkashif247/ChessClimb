import { formatScore } from '@/lib/format';
import { tidyOpeningName } from '@/lib/opening-name';
import type { AllGames } from '@/lib/types';

type Row = AllGames['openings'][number];

export function OpeningsTable({ rows }: { rows: Row[] }) {
  if (rows.length === 0) return <p className="text-subtle">No openings yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[420px] text-left text-sm">
        <caption className="sr-only">Openings you played, with wins, losses, draws and score</caption>
        <thead className="text-subtle">
          <tr>
            <th scope="col" className="py-2 pr-3 font-semibold">
              Opening
            </th>
            <th scope="col" className="py-2 pr-3 font-semibold">
              Colour
            </th>
            <th scope="col" className="py-2 pr-3 text-right font-semibold">
              Games
            </th>
            <th scope="col" className="py-2 pr-3 text-right font-semibold">
              W/L/D
            </th>
            <th scope="col" className="py-2 text-right font-semibold">
              Score
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.name}-${row.color}`} className="border-t border-line">
              <th scope="row" className="py-2 pr-3 font-medium">
                {tidyOpeningName(row.name)}
              </th>
              <td className="py-2 pr-3 capitalize">{row.color}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{row.games}</td>
              <td className="py-2 pr-3 text-right tabular-nums">
                {row.win}/{row.loss}/{row.draw}
              </td>
              <td className="py-2 text-right font-semibold tabular-nums">{formatScore(row)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
