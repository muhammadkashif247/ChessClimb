import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { pauseAnalysis, resumeAnalysis, setLowPowerMode, useAnalysisProgress } from '@/lib/runner/analysis';
import { useSyncProgress } from '@/lib/runner/sync';
import { AnalyserPanel, ANALYSER_EXPLAINER } from './AnalyserPanel';

vi.mock('@/lib/runner/analysis', () => ({
  useAnalysisProgress: vi.fn(),
  pauseAnalysis: vi.fn(),
  resumeAnalysis: vi.fn(),
  setLowPowerMode: vi.fn(),
}));
vi.mock('@/lib/runner/sync', () => ({ useSyncProgress: vi.fn() }));

const progress = vi.mocked(useAnalysisProgress);
const sync = vi.mocked(useSyncProgress);

const analysis = {
  deepDone: 37,
  deepTotal: 100,
  deepRemaining: 63,
  running: true,
  paused: null,
  workers: 3,
  maxWorkers: 4,
  nodes: 80000,
  reasons: ['Using 3 of 8 CPU cores'],
  current: [{ gameId: 'g1', label: 'vs opp, 3 Dec', done: 20, total: 80 }],
  positionsPerSecond: 4,
  etaSeconds: 360,
};

describe('AnalyserPanel', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(pauseAnalysis).mockClear();
    vi.mocked(resumeAnalysis).mockClear();
    vi.mocked(setLowPowerMode).mockClear();
    progress.mockReturnValue(analysis);
    sync.mockReturnValue({
      running: true,
      error: null,
      state: { status: 'syncing', months_done: 12, months_total: 24, games_total: 300 },
    });
  });

  it('shows download, analysis, speed, time left and engines', () => {
    render(<AnalyserPanel onClose={() => undefined} />);
    expect(screen.getByText('Downloading: 12 of 24 months, 300 games so far.')).toBeInTheDocument();
    expect(screen.getByText('37 of 100 games analysed.')).toBeInTheDocument();
    expect(screen.getByText('vs opp, 3 Dec')).toBeInTheDocument();
    expect(screen.getByText('Speed: 4 positions/s · Time left: about 6 min')).toBeInTheDocument();
    expect(screen.getByText('Engines: 3 of 4')).toBeInTheDocument();
    expect(screen.getByText('Using 3 of 8 CPU cores')).toBeInTheDocument();
  });

  it('shows the explanation verbatim', () => {
    render(<AnalyserPanel onClose={() => undefined} />);
    expect(screen.getByText(ANALYSER_EXPLAINER)).toBeInTheDocument();
    expect(ANALYSER_EXPLAINER).toContain('closing it pauses the analysis, and it continues next time');
  });

  it('pauses while running and resumes when the user paused', () => {
    const { unmount } = render(<AnalyserPanel onClose={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(pauseAnalysis).toHaveBeenCalledTimes(1);
    unmount();

    progress.mockReturnValue({ ...analysis, paused: 'user' });
    render(<AnalyserPanel onClose={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    expect(resumeAnalysis).toHaveBeenCalledTimes(1);
  });

  it('saves and applies the Use less power switch', () => {
    render(<AnalyserPanel onClose={() => undefined} />);
    const toggle = screen.getByRole('switch', { name: 'Use less power' });
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    expect(toggle).toBeChecked();
    expect(localStorage.getItem('cc:engine:lowpower')).toBe('true');
    expect(setLowPowerMode).toHaveBeenCalledWith(true);
  });

  it('calls onClose from the Close button', () => {
    const onClose = vi.fn();
    render(<AnalyserPanel onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('puts a polite live summary in a status region', () => {
    render(<AnalyserPanel onClose={() => undefined} />);
    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByRole('status')).toHaveTextContent('37 of 100 games analysed.');
  });
});
