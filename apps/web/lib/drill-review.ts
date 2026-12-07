import { formatDate } from './format';

// The API sends next_due_at null for a learned line; a date in year 9999 or later means the same.
export function isLearned(nextDue: string | null): boolean {
  if (nextDue === null) return true;
  const date = new Date(nextDue);
  return Number.isFinite(date.getTime()) && date.getUTCFullYear() >= 9999;
}

export function reviewText(nextDue: string | null): string {
  return isLearned(nextDue) ? "Learned — won't come back." : `Next review: ${formatDate(nextDue as string)}.`;
}
