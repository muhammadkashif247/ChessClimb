import { describe, expect, it } from 'vitest';
import type { Weakness } from '@/lib/types';
import { pickWeakness } from './facts';

const TOP: Weakness['top'] = [
  { key: 'opening', score: 3, evidence: '2.7 opening errors per game' },
  { key: 'piece_safety', score: 2, evidence: '1.2 pieces left unprotected per game' },
];

describe('pickWeakness', () => {
  it('shows the biggest weakness when the top habit is another topic', () => {
    expect(pickWeakness(TOP, 'hung_piece')?.key).toBe('opening');
  });

  it('shows the next different weakness when the biggest is the top habit topic', () => {
    expect(pickWeakness(TOP, 'opening_error')?.key).toBe('piece_safety');
  });

  it('returns null when every weakness is the top habit topic', () => {
    expect(pickWeakness([TOP[0]], 'opening_error')).toBeNull();
  });

  it('shows the biggest weakness when there is no habit', () => {
    expect(pickWeakness(TOP, null)?.key).toBe('opening');
  });
});
