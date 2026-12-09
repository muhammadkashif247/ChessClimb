// A failed "Retry your mistakes" attempt also counts against the matching own puzzle, so it comes back due (spec 16 §2.2).
import { clientApi } from '@/lib/client-api';

// Posts a failed attempt for the own puzzle `own-{gameId}-{ply}`. A missing puzzle (404) or any other error is ignored.
export async function recordRetryMiss(gameId: string, ply: number, ms: number): Promise<void> {
  try {
    await clientApi(`/puzzles/${encodeURIComponent(`own-${gameId}-${ply}`)}/attempt`, {
      method: 'POST',
      body: { solved: false, ms },
    });
  } catch {
    // Silent by design: the retry itself already showed the result.
  }
}
