// Eval text for prompts and templates: pawns with a sign (`+0.4`), or `#N` / `-#N` for mate.
// Port of apps/api/src/coach/format.rs.

export function evalText(cp: number | null | undefined, mate: number | null | undefined): string {
  if (mate != null) return mate < 0 ? `-#${-mate}` : `#${mate}`;
  if (cp != null) return `${cp >= 0 ? '+' : ''}${(cp / 100).toFixed(1)}`;
  return 'unknown';
}
