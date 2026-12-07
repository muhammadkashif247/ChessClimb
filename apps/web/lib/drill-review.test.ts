import { describe, expect, it } from 'vitest';
import { isLearned, reviewText } from './drill-review';

describe('opening drill review', () => {
  it('treats null as learned', () => {
    expect(isLearned(null)).toBe(true);
    expect(reviewText(null)).toBe("Learned — won't come back.");
  });

  it('treats a far-future year as learned', () => {
    expect(isLearned('9999-12-31T00:00:00Z')).toBe(true);
    expect(reviewText('9999-12-31T00:00:00Z')).toBe("Learned — won't come back.");
  });

  it('shows the next review date for a near date', () => {
    expect(isLearned('2027-01-15T00:00:00Z')).toBe(false);
    expect(reviewText('2027-01-15T00:00:00Z')).toBe('Next review: 15 Jan 2027.');
  });
});
