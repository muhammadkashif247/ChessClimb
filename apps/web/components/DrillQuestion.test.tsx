import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DrillQuestion } from './DrillQuestion';
import { clientApi } from '@/lib/client-api';
import { drillMoveOk } from './train-engine';
import type { DrillAnswerResponse, DrillNextResponse } from '@/lib/types';

// Capture the props the board receives so the test can play a move through them.
const captured = vi.hoisted(() => ({ onMove: null as null | ((uci: string) => boolean) }));
vi.mock('./Board', () => ({
  Board: (props: { onMove: (uci: string) => boolean }) => {
    captured.onMove = props.onMove;
    return null;
  },
}));
vi.mock('@/lib/client-api', () => ({ clientApi: vi.fn(), ClientApiError: class extends Error {} }));
vi.mock('./train-engine', () => ({ drillMoveOk: vi.fn() }));

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const QUESTION: DrillNextResponse = {
  id: 'abc:12',
  fen: START,
  orientation: 'white',
  last_move_uci: null,
  question: 'What does your opponent threaten?',
  options: [
    { id: 'a', text: 'Your queen is attacked' },
    { id: 'b', text: 'Nothing big' },
  ],
  origin: null,
};
const ANSWER: DrillAnswerResponse = {
  threat_correct: true,
  move_ok: true,
  correct_option_id: 'a',
  best_san: 'e4',
  passed: true,
};

beforeEach(() => {
  vi.clearAllMocks();
  captured.onMove = null;
});

async function chooseAndAdvance() {
  vi.mocked(clientApi).mockImplementation(async (path: string) => {
    if (path === '/drill/next') return QUESTION;
    return ANSWER;
  });
  render(<DrillQuestion />);
  fireEvent.click(await screen.findByRole('radio', { name: 'Your queen is attacked' }));
  fireEvent.click(screen.getByRole('button', { name: 'Next: play your move' }));
}

describe('DrillQuestion', () => {
  it('sends move_ok from the browser engine check with the answer', async () => {
    vi.mocked(drillMoveOk).mockResolvedValue(true);
    await chooseAndAdvance();
    act(() => {
      captured.onMove?.('e2e4');
    });
    expect(drillMoveOk).toHaveBeenCalledWith(START, 'e2e4');
    await waitFor(() =>
      expect(clientApi).toHaveBeenCalledWith('/drill/abc%3A12/answer', {
        method: 'POST',
        body: { option_id: 'a', move_uci: 'e2e4', move_ok: true },
      }),
    );
    expect(await screen.findByText('Passed')).toBeInTheDocument();
  });

  it('sends move_ok false when the engine says the move loses too much', async () => {
    vi.mocked(drillMoveOk).mockResolvedValue(false);
    vi.mocked(clientApi).mockImplementation(async (path: string) =>
      path === '/drill/next' ? QUESTION : { ...ANSWER, move_ok: false, passed: false },
    );
    render(<DrillQuestion />);
    fireEvent.click(await screen.findByRole('radio', { name: 'Your queen is attacked' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next: play your move' }));
    act(() => {
      captured.onMove?.('e2e4');
    });
    await waitFor(() =>
      expect(clientApi).toHaveBeenCalledWith(
        '/drill/abc%3A12/answer',
        expect.objectContaining({ body: expect.objectContaining({ move_ok: false }) }),
      ),
    );
  });

  it('puts the piece back and asks again when the check or save fails', async () => {
    vi.mocked(drillMoveOk).mockRejectedValue(new Error('engine failed'));
    await chooseAndAdvance();
    act(() => {
      captured.onMove?.('e2e4');
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be checked or saved');
  });

  it('says which of your games the position came from', async () => {
    vi.mocked(clientApi).mockResolvedValue({
      ...QUESTION,
      origin: { game_id: 'g9', opp_username: 'rival', end_time: '2026-11-02T10:00:00Z', move_no: 14 },
    });
    render(<DrillQuestion />);
    expect(await screen.findByText('From your game vs rival · 2 Nov 2026 · move 14')).toBeInTheDocument();
  });

  it('shows no origin line for a position without one', async () => {
    vi.mocked(clientApi).mockResolvedValue(QUESTION);
    render(<DrillQuestion />);
    await screen.findByRole('radio', { name: 'Your queen is attacked' });
    expect(screen.queryByText(/From your game/)).not.toBeInTheDocument();
  });
});
