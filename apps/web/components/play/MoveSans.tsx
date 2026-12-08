// The moves in SAN, two per row (white then black).
export function MoveSans({ sans }: { sans: string[] }) {
  if (sans.length === 0) return <p className="text-subtle">No moves yet.</p>;
  const rows: [string, string | undefined][] = [];
  for (let i = 0; i < sans.length; i += 2) rows.push([sans[i], sans[i + 1]]);
  return (
    <ol aria-label="Moves" className="flex flex-col gap-1">
      {rows.map(([white, black], row) => (
        <li key={row} className="grid grid-cols-[2.5rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-1">
          <span className="text-sm text-subtle tabular-nums">{row + 1}.</span>
          <span className="font-semibold">{white}</span>
          <span className="font-semibold">{black ?? ''}</span>
        </li>
      ))}
    </ol>
  );
}
