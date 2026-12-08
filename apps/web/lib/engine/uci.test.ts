import { describe, expect, it } from 'vitest';
import { parseAnalysis, parseBestmove } from './uci';

const lines = (text: string): string[] => text.split('\n');

describe('parseAnalysis', () => {
  it('reads cp score and pv from the last info line', () => {
    const eval_ = parseAnalysis(
      lines(
        'info depth 1 score cp 5 pv e2e4\ninfo depth 6 seldepth 9 score cp -34 lowerbound nodes 9 pv e2e4 e7e5 g1f3\nbestmove e2e4 ponder e7e5',
      ),
    );
    expect(eval_).toEqual({ best_uci: 'e2e4', cp: -34, mate: null, pv_uci: ['e2e4', 'e7e5', 'g1f3'] });
  });

  it('reads mate scores', () => {
    const eval_ = parseAnalysis(lines('info depth 3 score mate -2 pv h1h2\nbestmove h1h2'));
    expect([eval_.cp, eval_.mate]).toEqual([null, -2]);
  });

  it('throws when there is no move', () => {
    expect(() => parseAnalysis(lines('bestmove (none)'))).toThrow('engine gave no move');
  });

  it('throws when no info line has a score', () => {
    expect(() => parseAnalysis(lines('info depth 1 pv e2e4\nbestmove e2e4'))).toThrow('engine sent no score');
  });
});

describe('parseBestmove', () => {
  it('returns null for (none)', () => {
    expect(parseBestmove(lines('bestmove (none)'))).toBeNull();
  });
});

describe('parseAnalysis bounds', () => {
  // Parity with the ported Rust test: the last scored info line wins, even when it is a lowerbound.
  it('uses a lowerbound line when it is the last scored line', () => {
    const e = parseAnalysis(lines('info depth 1 score cp 5 pv e2e4\ninfo depth 6 score cp -34 lowerbound pv e2e4\nbestmove e2e4'));
    expect(e.cp).toBe(-34);
  });
});
