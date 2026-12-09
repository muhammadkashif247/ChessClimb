// The `?ply=N` query of /review/{id}: a whole number of plies, or null when absent or malformed.
export function parsePly(raw: string | string[] | undefined): number | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === undefined || !/^\d+$/.test(value)) return null;
  const ply = Number(value);
  return Number.isSafeInteger(ply) ? ply : null;
}
