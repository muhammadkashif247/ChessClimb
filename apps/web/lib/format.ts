// Display formats shared by pages and cards. Dates use UTC so server and browser print the same text.

// "mm:ss" for a clock in seconds. null means not enough games yet.
export function formatMmSs(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return '—';
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  return `${String(minutes).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

// Evaluation from the mover's point of view: signed pawns (+1.2), or #N for mate (#-N when mated).
export function formatEval(cp: number | null, mate: number | null): string {
  if (mate !== null) return mate >= 0 ? `#${mate}` : `#-${Math.abs(mate)}`;
  if (cp === null) return '—';
  const pawns = cp / 100;
  // The sign comes from the rounded value, so -3 cp prints "0.0", not "-0.0".
  const magnitude = Math.abs(pawns).toFixed(1);
  if (Number(magnitude) === 0) return '0.0';
  return `${pawns < 0 ? '-' : '+'}${magnitude}`;
}

export function formatPct(rate: number | null): string {
  return rate === null ? '—' : `${Math.round(rate * 100)}%`;
}

// Score is points out of games played, a draw counting half.
export function formatScore(row: { win: number; draw: number; games: number }): string {
  if (row.games === 0) return '—';
  return formatPct((row.win + row.draw / 2) / row.games);
}

// Pass `now` to drop the year when the date falls in that UTC year (e.g. "9 Dec" in 2026).
export function formatDate(iso: string, now?: Date): string {
  const d = new Date(iso);
  const sameYear = now !== undefined && d.getUTCFullYear() === now.getUTCFullYear();
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  });
}
