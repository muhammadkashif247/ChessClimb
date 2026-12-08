import { describe, expect, it } from 'vitest';
import { userView } from './user-view';

describe('userView', () => {
  it('keeps the eval when the user is to move', () => {
    expect(userView({ best_uci: 'e2e4', cp: 120, mate: null, pv_uci: [] }, 'w', 'white')).toEqual({ cp: 120, mate: null });
    expect(userView({ best_uci: 'e7e5', cp: null, mate: -3, pv_uci: [] }, 'b', 'black')).toEqual({ cp: null, mate: -3 });
  });

  it('negates when the opponent is to move', () => {
    expect(userView({ best_uci: 'e7e5', cp: 80, mate: null, pv_uci: [] }, 'b', 'white')).toEqual({ cp: -80, mate: null });
    expect(userView({ best_uci: 'e2e4', cp: null, mate: 2, pv_uci: [] }, 'w', 'black')).toEqual({ cp: null, mate: -2 });
  });

  it('keeps a zero score as +0', () => {
    expect(Object.is(userView({ best_uci: 'a', cp: 0, mate: null, pv_uci: [] }, 'w', 'black').cp, 0)).toBe(true);
  });
});
