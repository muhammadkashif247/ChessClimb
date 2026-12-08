import { describe, expect, it } from 'vitest';
import { isAllowedPath } from './bff-allowlist';

describe('isAllowedPath', () => {
  const allowed: [string, string][] = [
    ['POST', '/auth/device-code'],
    ['GET', '/me'],
    ['DELETE', '/me'],
    ['POST', '/sync/step'],
    ['GET', '/sync/status'],
    ['GET', '/analysis/queue'],
    ['POST', '/analysis/3f2c9a10-1111-4b2a-9d1e-000000000001'],
    ['GET', '/insights'],
    ['GET', '/insights/deep'],
    ['GET', '/games'],
    ['GET', '/games/3f2c9a10-1111-4b2a-9d1e-000000000001/moves'],
    ['GET', '/ladder'],
    ['GET', '/goals'],
    ['GET', '/plan/today'],
    ['GET', '/puzzles/next'],
    ['GET', '/puzzles/batch'],
    ['GET', '/puzzles/rush'],
    ['POST', '/puzzles/own-123-4/attempt'],
    ['POST', '/puzzles/attempts/bulk'],
    ['GET', '/drill/next'],
    ['POST', '/drill/d1/answer'],
    ['POST', '/drill/2f656b1e-2ffb-4dcc-83ed-44ce531a3de7:17/answer'],
    ['POST', '/drill/2f656b1e-2ffb-4dcc-83ed-44ce531a3de7%3A17/answer'],
    ['GET', '/scenarios'],
    ['POST', '/scenarios/s1/runs'],
    ['POST', '/scenario-runs/r1/finish'],
    ['GET', '/openings/repertoire'],
    ['GET', '/openings/drill'],
    ['POST', '/openings/drill/400-line'],
    ['POST', '/openings/drill/400-1000:white:0'],
    ['GET', '/openings/deviations'],
    ['GET', '/lessons'],
    ['GET', '/lessons/400-piece-safety'],
    ['PUT', '/lessons/400-piece-safety'],
    ['POST', '/lessons/400-piece-safety/complete'],
    ['GET', '/coach/context'],
  ];

  it.each(allowed)('allows %s %s', (method, path) => {
    expect(isAllowedPath(method, path)).toBe(true);
  });

  const rejected: [string, string][] = [
    ['GET', '/auth/start'],
    ['POST', '/auth/verify'],
    ['POST', '/auth/logout'],
    ['GET', '/healthz'],
    ['POST', '/me'],
    ['DELETE', '/sync/step'],
    ['POST', '/sync'],
    ['POST', '/games/abc/explain/12'],
    ['POST', '/scenario-runs/r1/move'],
    ['GET', '/coach/messages'],
    ['POST', '/coach/messages'],
    ['PUT', '/lessons'],
    ['PUT', '/lessons/a/b'],
    ['POST', '/analysis/a/b'],
    ['POST', '/analysis/a..b'],
    ['PUT', '/analysis/abc'],
    ['GET', '/games/..'],
    ['GET', '/games/a/b'],
    ['POST', '/games/abc/moves'],
    ['GET', '/games/abc/moves/extra'],
    ['GET', '/games/abc/moves/1'],
    ['GET', '/admin'],
    ['GET', '/me/../games'],
    ['PUT', '/me'],
    ['GET', '/puzzles/batch/extra'],
    ['POST', '/insights/deep'],
    ['GET', '/insights/deep/extra'],
    ['POST', '/puzzles/rush'],
    ['POST', '/openings/drill/a..b'],
    ['POST', '/openings/drill/a/b'],
    ['POST', '/drill/2f656b1e-2ffb-4dcc-83ed-44ce531a3de7:17/extra/answer'],
    ['POST', '/drill/a..b:1/answer'],
    ['POST', '/drill/a%2Fb:1/answer'],
    ['POST', '/drill/a:17/answer/../../me'],
    ['GET', '/drill/d1/answer'],
  ];

  it.each(rejected)('rejects %s %s', (method, path) => {
    expect(isAllowedPath(method, path)).toBe(false);
  });
});
