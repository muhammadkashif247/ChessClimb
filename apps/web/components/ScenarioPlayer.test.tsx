import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ScenarioPlayer } from './ScenarioPlayer';
import { clientApi } from '@/lib/client-api';
import { scenarioDebrief } from '@/lib/ai/debrief';

const captured = vi.hoisted(() => ({ onMove: null as null | ((uci: string) => boolean) }));
vi.mock('./Board', () => ({
  Board: (props: { onMove: (uci: string) => boolean }) => {
    captured.onMove = props.onMove;
    return null;
  },
}));
vi.mock('@/lib/client-api', () => ({ clientApi: vi.fn() }));
vi.mock('@/lib/ai/debrief', () => ({ scenarioDebrief: vi.fn() }));

// The engine is faked; the rest of train-engine (win%, legality, final eval) runs for real.
const { engine } = vi.hoisted(() => ({ engine: { evaluate: vi.fn(), play: vi.fn() } }));
vi.mock('@/lib/engine/engine', () => ({ getEngine: () => engine }));

// White to move: Ra8 is mate (the black king on g8 is boxed in by its own pawns).
const MATE_IN_ONE = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1';
const RUN = {
  run_id: 'run-1',
  fen: MATE_IN_ONE,
  orientation: 'white',
  objective: 'win',
  moves_left: 12,
  engine_skill: 5,
  start_cp: 100,
};

beforeEach(() => {
  vi.clearAllMocks();
  captured.onMove = null;
  // Any position after the user's mate is terminal for the engine: mate 0 is "side to move is mated".
  engine.evaluate.mockResolvedValue({ best_uci: '', cp: null, mate: 0, pv_uci: [] });
  vi.mocked(clientApi).mockImplementation(async (path: string) => {
    if (path.endsWith('/runs')) return RUN;
    if (path.endsWith('/finish')) {
      return {
        status: 'passed',
        final_cp: null,
        debrief_facts: {
          theme: 'missed_win',
          objective: 'win',
          start_cp: 100,
          final_cp: null,
          final_mate: 1,
          user_moves_san: ['Ra8#'],
          engine_moves_san: [],
          result: 'passed',
        },
      };
    }
    if (path === '/coach/context') return { band: '400-600' };
    if (path === '/scenarios') return { groups: [] };
    throw new Error(`unexpected ${path}`);
  });
  vi.mocked(scenarioDebrief).mockResolvedValue({
    debrief: { verdict: 'Clean finish.', key_moment: 'Ra8 was mate.', tip: 'Check the back rank.' },
    source: 'template',
  });
});

describe('ScenarioPlayer', () => {
  it('ends after the user mates, sends the final eval, then shows the debrief', async () => {
    render(<ScenarioPlayer scenarioId="sc-1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Start scenario' }));
    await waitFor(() => expect(captured.onMove).not.toBeNull());

    act(() => {
      captured.onMove?.('a1a8');
    });

    expect(await screen.findByText('Passed')).toBeInTheDocument();
    expect(clientApi).toHaveBeenCalledWith('/scenario-runs/run-1/finish', {
      method: 'POST',
      body: { moves_uci: ['a1a8'], final_cp: null, final_mate: 1 },
    });
    expect(await screen.findByText('Clean finish.')).toBeInTheDocument();
    expect(screen.getByText('Template debrief')).toBeInTheDocument();
    expect(scenarioDebrief).toHaveBeenCalledWith(expect.objectContaining({ objective: 'win' }), '400-600');
  });

  it('shows the start button again when the run cannot start', async () => {
    vi.mocked(clientApi).mockRejectedValueOnce(new Error('down'));
    render(<ScenarioPlayer scenarioId="sc-1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Start scenario' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('could not start');
    expect(screen.getByRole('button', { name: 'Start scenario' })).toBeEnabled();
  });
});
