import { describe, expect, it } from 'vitest';
import { tidyOpeningName } from './opening-name';

describe('tidyOpeningName', () => {
  it.each([
    ['Kings Indian Defense', "King's Indian Defense"],
    ['Queens Gambit Declined', "Queen's Gambit Declined"],
    ['Petrovs Defense', "Petrov's Defense"],
    ['Alekhines Defense', "Alekhine's Defense"],
    ['Owens Defense', "Owen's Defense"],
    ['Philidors Defense', "Philidor's Defense"],
  ])('tidies %s', (raw, tidy) => {
    expect(tidyOpeningName(raw)).toBe(tidy);
  });

  it('leaves names alone that only contain the word as part of another word', () => {
    expect(tidyOpeningName('Kingsfield Attack')).toBe('Kingsfield Attack');
    expect(tidyOpeningName('Queenside Attack')).toBe('Queenside Attack');
  });

  it('leaves ordinary names unchanged', () => {
    expect(tidyOpeningName('Scandinavian Defense')).toBe('Scandinavian Defense');
  });
});
