'use client';

import { Button } from '@/components/ui';
import { retryTargets } from '@/lib/review/retry';
import type { Analysis } from '@/lib/review/types';

// Shown once the analysis is complete and the user has at least one mistake or blunder to retry.
export function RetryButton({ analysis, onStart }: { analysis: Analysis; onStart: () => void }) {
  if (!analysis.complete || retryTargets(analysis.moves, analysis.game.color).length === 0) return null;
  return (
    <Button variant="ghost" onClick={onStart}>
      Retry mistakes
    </Button>
  );
}
