// The best line as SAN chips, e.g. "Nxf7 Kxf7 Qh5+".
export function SanChips({ moves, label = 'Best line' }: { moves: string[]; label?: string }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-semibold">{label}</p>
      <ol className="flex flex-wrap gap-2">
        {moves.map((san, i) => (
          <li key={`${i}-${san}`} className="rounded-lg border border-line-strong bg-surface-2 px-2.5 py-1 font-mono text-sm">
            {san}
          </li>
        ))}
      </ol>
    </div>
  );
}
