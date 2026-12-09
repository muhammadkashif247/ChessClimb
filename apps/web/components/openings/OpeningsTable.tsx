import { formatScore } from '@/lib/format';
import { tidyOpeningName } from '@/lib/opening-name';
import type { OpeningRecord } from '@/lib/types/openings-mine';

// One row per opening and colour, with games, wins / losses / draws and score. Scrolls sideways rather than clipping.
export function OpeningsTable({ rows }: { rows: OpeningRecord[] }) {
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
              Wins / losses / draws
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
              <td className="py-2 pr-3">{row.color === 'white' ? 'White' : 'Black'}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{row.games}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{`${row.win} / ${row.loss} / ${row.draw}`}</td>
              <td className="py-2 text-right font-semibold tabular-nums">{formatScore(row)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
