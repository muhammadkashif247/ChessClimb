import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ScenarioEndScreen, type EndResult } from './ScenarioEndScreen';
import { clientApi } from '@/lib/client-api';

vi.mock('@/lib/client-api', () => ({ clientApi: vi.fn() }));

const end: EndResult = { status: 'passed', finalCp: 350, finalMate: null, debrief: 'unavailable' };

beforeEach(() => {
  vi.mocked(clientApi).mockResolvedValue({ items: [] } as never);
});

describe('ScenarioEndScreen', () => {
  it('shows the final evaluation in pawns', () => {
    render(<ScenarioEndScreen scenarioId="sc-1" end={end} onRetry={() => {}} />);
    expect(screen.getByText('+3.5')).toBeInTheDocument();
    expect(screen.queryByText(/Final evaluation/)).not.toBeInTheDocument();
  });

  it('leaves the evaluation out when the run has none', () => {
    render(<ScenarioEndScreen scenarioId="sc-1" end={{ ...end, finalCp: null }} onRetry={() => {}} />);
    expect(screen.queryByText(/At the end the evaluation was/)).not.toBeInTheDocument();
  });
});
