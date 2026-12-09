import { tidyOpeningName } from '@/lib/opening-name';
import type { OpeningRecord } from '@/lib/types/openings-mine';

// "What you play": one row per opening and colour, with the W / L / D counts.
export function OpeningsTable({ rows }: { rows: OpeningRecord[] }) {
  return (
    <div className="card overflow-x-auto p-0">
      <table className="w-full min-w-[420px] text-left tabular-nums">
        <thead className="text-sm text-faint">
          <tr>
            <th scope="col" className="px-4 py-3 font-semibold">
              Opening
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Colour
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Games
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              W / L / D
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.name}-${row.color}`} className="border-t-2 border-line">
              <td className="px-4 py-3 font-semibold">{tidyOpeningName(row.name)}</td>
              <td className="px-4 py-3">{row.color === 'white' ? 'White' : 'Black'}</td>
              <td className="px-4 py-3 text-right">{row.games}</td>
              <td className="px-4 py-3 text-right">{`${row.win} / ${row.loss} / ${row.draw}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
