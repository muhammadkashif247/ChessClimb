import { describe, expect, it } from 'vitest';
import { bucketFromText, evalBucket, whiteVerdict } from './plain-eval';

describe('evalBucket', () => {
  it.each([
    [300, 'clearly better'],
    [150, 'better'],
    [100, 'better'],
    [40, 'about equal'],
    [-99, 'about equal'],
    [-150, 'worse'],
    [-300, 'clearly worse'],
  ])('cp %i is %s', (cp, bucket) => {
    expect(evalBucket(cp, null)).toBe(bucket);
  });

  it('treats a mate for the side as clearly better, and against it as clearly worse', () => {
    expect(evalBucket(null, 3)).toBe('clearly better');
    expect(evalBucket(null, -2)).toBe('clearly worse');
  });
});

describe('bucketFromText', () => {
  it('reads signed pawn strings and mate strings', () => {
    expect(bucketFromText('+0.4')).toBe('about equal');
    expect(bucketFromText('-3.1')).toBe('clearly worse');
    expect(bucketFromText('#3')).toBe('clearly better');
    expect(bucketFromText('-#2')).toBe('clearly worse');
  });

  it('returns null for text it cannot read', () => {
    expect(bucketFromText('unknown')).toBeNull();
    expect(bucketFromText('')).toBeNull();
  });
});

describe('whiteVerdict', () => {
  it('flips the side-to-move score to White’s view', () => {
    expect(whiteVerdict(250, null, 'w')).toBe('White is better');
    expect(whiteVerdict(250, null, 'b')).toBe('Black is better');
    expect(whiteVerdict(-120, null, 'w')).toBe('Black is better');
  });

  it('says about equal inside one pawn', () => {
    expect(whiteVerdict(30, null, 'w')).toBe('About equal');
    expect(whiteVerdict(-30, null, 'b')).toBe('About equal');
  });
});
