import type { AnalysisProgress } from '@/lib/runner/analysis';
import type { SyncProgress } from '@/lib/runner/sync';

type Analysis = Partial<AnalysisProgress>;

// "about 6 min", or "under a minute". Null when there is no estimate yet.
export function formatEta(seconds: number | null | undefined): string | null {
  if (seconds == null || !Number.isFinite(seconds)) return null;
  if (seconds < 60) return 'under a minute';
  return `about ${Math.round(seconds / 60)} min`;
}

// "4 positions/s". Null until the runner has a rolling average.
export function formatSpeed(perSecond: number | null | undefined): string | null {
  if (perSecond == null || !Number.isFinite(perSecond)) return null;
  return `${Math.round(perSecond)} positions/s`;
}

// Short badge text. Null hides the badge (idle, or before the first status read).
export function pillLabel(sync: Pick<SyncProgress, 'running' | 'state'>, analysis: Analysis): string | null {
  if (sync.running) {
    const s = sync.state;
    return s && s.months_total > 0 ? `Downloading ${s.months_done}/${s.months_total} months` : 'Downloading your games';
  }
  // Nothing left to analyse: hidden, even when the analysis is paused.
  if (analysis.deepTotal == null || analysis.deepRemaining === 0) return null;
  const count = `${analysis.deepDone}/${analysis.deepTotal}`;
  if (analysis.paused != null) return `Paused ${count}`;
  if (analysis.running) return `Analysing ${count}`;
  return null;
}

// "1,204 games downloaded". The month count shows only while the sync runs.
export function downloadText(state: SyncProgress['state']): string {
  if (!state) return 'Your download has not started yet.';
  if (state.status === 'done') return `${state.games_total} games downloaded.`;
  if (state.months_total === 0) return 'Finding your games…';
  return `${state.games_total} games downloaded so far, month ${state.months_done} of ${state.months_total}.`;
}

export function analysisText(analysis: Analysis): string {
  if (analysis.deepTotal == null) return 'Analysis starts once your games are downloaded.';
  if (!(analysis.deepRemaining && analysis.deepRemaining > 0)) return `All ${analysis.deepTotal} games analysed.`;
  return `${analysis.deepDone} of ${analysis.deepTotal} games analysed.`;
}

// Speed and time left on one line, e.g. "4 positions/s · Time left: about 6 min".
export function liveLine(analysis: Analysis): string | null {
  const speed = formatSpeed(analysis.positionsPerSecond);
  const eta = formatEta(analysis.etaSeconds);
  const parts = [speed, eta ? `Time left: ${eta}` : null].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

export function pausedText(paused: AnalysisProgress['paused'] | undefined): string | null {
  switch (paused) {
    case 'user':
      return 'You paused the analysis.';
    case 'hidden':
      return 'Paused while this tab is hidden. It continues when you come back.';
    case 'review':
      return 'Paused while you review a game.';
    default:
      return null;
  }
}

// Plain-text summary for the screen-reader region. Throttled by the caller.
export function summaryLine(sync: Pick<SyncProgress, 'state'>, analysis: Analysis): string {
  return [downloadText(sync.state), analysisText(analysis), liveLine(analysis), pausedText(analysis.paused)]
    .filter(Boolean)
    .join(' ');
}
