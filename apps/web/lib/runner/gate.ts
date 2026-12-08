// Pauses analysis between positions (spec 15 §2): while a review is open, while the tab is hidden without
// background allowed, and after a user pause. A paused runner keeps its state and carries on when the pause ends.
export type PauseReason = 'user' | 'review' | 'hidden';

export type GateInputs = {
  isUserPaused(): boolean;
  reviewActive(): boolean;
  hidden(): boolean;
  onReason(reason: PauseReason | null): void;
  pollMs?: number;
};

const POLL_MS = 1000;

export function pauseReason(inputs: Pick<GateInputs, 'isUserPaused' | 'reviewActive' | 'hidden'>): PauseReason | null {
  if (inputs.isUserPaused()) return 'user';
  if (inputs.reviewActive()) return 'review';
  if (inputs.hidden()) return 'hidden';
  return null;
}

// 'go': analysis may take the next position. 'yield': a user pause or a hidden tab; the drain gives up the lock.
// A review pause waits in place.
export type GateResult = 'go' | 'yield';

// wait() resolves when nothing pauses analysis. It re-checks on wake() or every pollMs.
export function createGate(inputs: GateInputs) {
  const wakers = new Set<() => void>();
  const pollMs = inputs.pollMs ?? POLL_MS;
  return {
    reason: () => pauseReason(inputs),
    wake(): void {
      for (const wake of [...wakers]) wake();
    },
    async wait(): Promise<GateResult> {
      for (;;) {
        const reason = pauseReason(inputs);
        inputs.onReason(reason);
        if (reason === null) return 'go';
        if (reason !== 'review') return 'yield';
        await new Promise<void>((resolve) => {
          const done = () => {
            clearTimeout(timer);
            wakers.delete(done);
            resolve();
          };
          const timer = setTimeout(done, pollMs);
          wakers.add(done);
        });
      }
    },
  };
}
