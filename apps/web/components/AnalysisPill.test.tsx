import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAnalysisProgress } from '@/lib/runner/analysis';
import { AnalysisPill } from './AnalysisPill';

vi.mock('@/lib/runner/analysis', () => ({ useAnalysisProgress: vi.fn() }));

const progress = vi.mocked(useAnalysisProgress);

describe('AnalysisPill', () => {
  beforeEach(() => progress.mockReset());

  it('shows the deep count while deep games remain', () => {
    progress.mockReturnValue({ deepDone: 37, deepTotal: 100, deepRemaining: 63, running: true });
    render(<AnalysisPill />);
    expect(screen.getByRole('status')).toHaveTextContent('Analysing 37/100');
  });

  it('is hidden once no deep games remain', () => {
    progress.mockReturnValue({ deepDone: 100, deepTotal: 100, deepRemaining: 0, running: false });
    const { container } = render(<AnalysisPill />);
    expect(container).toBeEmptyDOMElement();
  });

  it('is hidden before the first status read', () => {
    progress.mockReturnValue({ deepDone: 0, deepTotal: null, deepRemaining: 0, running: false });
    const { container } = render(<AnalysisPill />);
    expect(container).toBeEmptyDOMElement();
  });
});
