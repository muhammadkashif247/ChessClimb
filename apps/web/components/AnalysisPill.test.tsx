import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAnalysisProgress } from '@/lib/runner/analysis';
import { useSyncProgress } from '@/lib/runner/sync';
import { AnalysisPill } from './AnalysisPill';

vi.mock('@/lib/runner/analysis', () => ({
  useAnalysisProgress: vi.fn(),
  pauseAnalysis: vi.fn(),
  resumeAnalysis: vi.fn(),
  setLowPowerMode: vi.fn(),
}));
vi.mock('@/lib/runner/sync', () => ({ useSyncProgress: vi.fn() }));

const progress = vi.mocked(useAnalysisProgress);
const sync = vi.mocked(useSyncProgress);
const idleSync = { running: false, state: null, error: null };

const base = {
  deepDone: 0,
  deepTotal: null,
  deepRemaining: 0,
  running: false,
  paused: null,
  workers: 1,
  maxWorkers: 2,
  nodes: 80000,
  reasons: [],
  current: [],
  positionsPerSecond: null,
  etaSeconds: null,
};

describe('AnalysisPill', () => {
  beforeEach(() => {
    progress.mockReset();
    sync.mockReturnValue(idleSync);
  });

  it('is a button that shows the analysis count while deep games remain', () => {
    progress.mockReturnValue({ ...base, deepDone: 37, deepTotal: 100, deepRemaining: 63, running: true });
    render(<AnalysisPill />);
    expect(screen.getByRole('button', { name: 'Analysing 37/100' })).toHaveAttribute('aria-haspopup', 'dialog');
  });

  it('shows Paused while the analysis is paused', () => {
    progress.mockReturnValue({ ...base, deepDone: 37, deepTotal: 100, deepRemaining: 63, paused: 'hidden' });
    render(<AnalysisPill />);
    expect(screen.getByRole('button', { name: 'Paused 37/100' })).toBeInTheDocument();
  });

  it('shows the download while sync runs', () => {
    sync.mockReturnValue({
      running: true,
      error: null,
      state: { status: 'syncing', months_done: 12, months_total: 24, games_total: 300 },
    });
    progress.mockReturnValue({ ...base });
    render(<AnalysisPill />);
    expect(screen.getByRole('button', { name: 'Downloading 12/24 months' })).toBeInTheDocument();
  });

  it('is hidden once no deep games remain', () => {
    progress.mockReturnValue({ ...base, deepDone: 100, deepTotal: 100, deepRemaining: 0 });
    const { container } = render(<AnalysisPill />);
    expect(container).toBeEmptyDOMElement();
  });

  it('is hidden when idle with games left that cannot be processed', () => {
    progress.mockReturnValue({ ...base, deepDone: 37, deepTotal: 100, deepRemaining: 63 });
    const { container } = render(<AnalysisPill />);
    expect(container).toBeEmptyDOMElement();
  });

  it('is hidden before the first status read', () => {
    progress.mockReturnValue({ ...base });
    const { container } = render(<AnalysisPill />);
    expect(container).toBeEmptyDOMElement();
  });

  it('opens the analyser panel when clicked', () => {
    progress.mockReturnValue({ ...base, deepDone: 37, deepTotal: 100, deepRemaining: 63, running: true });
    render(<AnalysisPill />);
    fireEvent.click(screen.getByRole('button', { name: 'Analysing 37/100' }));
    expect(screen.getByRole('heading', { name: 'Your analyser' })).toBeInTheDocument();
  });
});
