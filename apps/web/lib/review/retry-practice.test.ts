import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ClientApiError, clientApi } from '@/lib/client-api';
import { recordRetryMiss } from './retry-practice';

vi.mock('@/lib/client-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/client-api')>()),
  clientApi: vi.fn(),
}));

beforeEach(() => vi.clearAllMocks());

describe('recordRetryMiss', () => {
  it('posts a failed attempt to the own puzzle for that game and ply', async () => {
    vi.mocked(clientApi).mockResolvedValueOnce({ puzzle_rating: 1200, delta: -5 });
    await recordRetryMiss('g1', 14, 4200);
    expect(clientApi).toHaveBeenCalledWith('/puzzles/own-g1-14/attempt', {
      method: 'POST',
      body: { solved: false, ms: 4200 },
    });
  });

  it('ignores a 404 without throwing', async () => {
    vi.mocked(clientApi).mockRejectedValueOnce(new ClientApiError(404, 'not_found', 'nope'));
    await expect(recordRetryMiss('g1', 3, 10)).resolves.toBeUndefined();
  });

  it('ignores a network failure too', async () => {
    vi.mocked(clientApi).mockRejectedValueOnce(new TypeError('offline'));
    await expect(recordRetryMiss('g1', 3, 10)).resolves.toBeUndefined();
  });
});
