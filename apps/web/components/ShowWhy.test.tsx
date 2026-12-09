import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getEngine } from '@/lib/engine/engine';
import { EngineShowWhy, ShowWhy, WHY_NODES } from './ShowWhy';

const seen = vi.hoisted(() => ({ props: null as null | { arrows?: { from: string; to: string }[]; fen: string } }));

vi.mock('./Board', () => ({
  Board: (props: { arrows?: { from: string; to: string }[]; fen: string }) => {
    seen.props = props;
    return null;
  },
}));

const evaluate = vi.fn(async () => ({ best_uci: '', cp: 0, mate: null, pv_uci: ['e2e4', 'e7e5'] }));
vi.mock('@/lib/engine/engine', () => ({ getEngine: () => ({ evaluate }) }));

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

beforeEach(() => {
  seen.props = null;
  vi.clearAllMocks();
});

describe('ShowWhy', () => {
  it('shows the first sentence with an arrow, and steps back and forward', () => {
    render(<ShowWhy fen={START} moves={['e2e4', 'e7e5']} userColor="white" onClose={() => undefined} />);
    expect(screen.getByText('You move the pawn to e4.')).toBeInTheDocument();
    expect(seen.props?.arrows).toEqual([{ from: 'e2', to: 'e4' }]);
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Forward' }));
    expect(screen.getByText('Your opponent moves the pawn to e5.')).toBeInTheDocument();
    expect(seen.props?.arrows).toEqual([{ from: 'e7', to: 'e5' }]);
    expect(screen.getByRole('button', { name: 'Forward' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('You move the pawn to e4.')).toBeInTheDocument();
  });

  it('closes on "Got it"', () => {
    const onClose = vi.fn();
    render(<ShowWhy fen={START} moves={['e2e4']} userColor="white" onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Got it' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('says so when there is no line', () => {
    render(<ShowWhy fen={START} moves={[]} userColor="white" onClose={() => undefined} />);
    expect(screen.getByText('There is no line to show here.')).toBeInTheDocument();
  });
});

describe('EngineShowWhy', () => {
  it('asks the engine for the line after the wrong move and plays it', async () => {
    render(<EngineShowWhy fen={START} userColor="black" />);
    fireEvent.click(screen.getByRole('button', { name: 'Show why' }));
    await waitFor(() => expect(screen.getByText('Your opponent moves the pawn to e4.')).toBeInTheDocument());
    expect(getEngine().evaluate).toHaveBeenCalledWith(START, { nodes: WHY_NODES });
  });
});
