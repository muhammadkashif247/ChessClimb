import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { analysisWith } from '@/app/(app)/review/[id]/review-fixture';
import type { Analysis } from '@/lib/review/types';
import { askGame } from '@/lib/ai/game-chat';
import { saveSettings } from '@/lib/ai/settings';
import { GameAssistant } from './GameAssistant';

vi.mock('@/lib/ai/game-chat', () => ({ askGame: vi.fn() }));
const ask = vi.mocked(askGame);

const onJump = vi.fn();

// Owns the open state, as ReviewView does. `current` is the ply on the board.
function Harness({ analysis, current = 0 }: { analysis: Analysis; current?: number }) {
  const [open, setOpen] = useState(false);
  return (
    <GameAssistant analysis={analysis} current={current} band="400-600" open={open} onOpenChange={setOpen} onJump={onJump} />
  );
}

const answer = (text: string, source: 'ai' | 'engine' = 'ai') => ({ text, source, notice: null, discarded: false });

beforeEach(() => {
  window.localStorage.clear();
  saveSettings({ provider: 'groq', key: 'gsk_test', model: 'openai/gpt-oss-20b' });
  ask.mockReset();
  onJump.mockReset();
});

describe('GameAssistant button', () => {
  it('is disabled with a hint until the analysis finishes', () => {
    render(<Harness analysis={{ ...analysisWith(), complete: false }} />);
    expect(screen.getByRole('button', { name: 'Assistant' })).toBeDisabled();
    expect(screen.getByText('Ready when the analysis finishes')).toBeInTheDocument();
  });

  it('is enabled once complete, with no hint', () => {
    render(<Harness analysis={analysisWith()} />);
    expect(screen.getByRole('button', { name: 'Assistant' })).toBeEnabled();
    expect(screen.queryByText('Ready when the analysis finishes')).not.toBeInTheDocument();
  });
});

describe('GameAssistant panel', () => {
  it('opens a non-modal dialog with focus on the input', () => {
    render(<Harness analysis={analysisWith()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Assistant' }));
    expect(screen.getByRole('dialog', { name: 'Assistant · your game vs them' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Your question' })).toHaveFocus();
  });

  it('renders the panel in the body, above the review and the bottom nav, with a safe-area bottom', () => {
    render(<Harness analysis={analysisWith()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Assistant' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.parentElement).toBe(document.body);
    expect(dialog).toHaveClass('z-50', 'lg:w-[24rem]', 'pb-[env(safe-area-inset-bottom)]');
  });

  it('closes with Esc and returns focus to the button', () => {
    render(<Harness analysis={analysisWith()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Assistant' }));
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Your question' }), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Assistant' })).toHaveFocus();
  });

  it('closes with the Close button', () => {
    render(<Harness analysis={analysisWith()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Assistant' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps the conversation when it is closed and reopened', async () => {
    ask.mockResolvedValue(answer('Your slip was Nf3.'));
    render(<Harness analysis={analysisWith()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Assistant' }));
    fireEvent.click(screen.getByRole('button', { name: 'Where did I go wrong?' }));
    expect(await screen.findByText('Your slip was Nf3.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: 'Assistant' }));
    expect(screen.getByText('Your slip was Nf3.')).toBeInTheDocument();
  });

  it('links to AI settings when there is no key', async () => {
    window.localStorage.clear();
    render(<Harness analysis={analysisWith()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Assistant' }));
    expect(await screen.findByRole('link', { name: 'Add your AI key' })).toHaveAttribute('href', '/settings/ai');
  });
});

describe('GameAssistant chips and questions', () => {
  it('shows four suggestion chips in the empty state', () => {
    render(<Harness analysis={analysisWith()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Assistant' }));
    for (const chip of [
      'Where did I go wrong?',
      'What was my best moment?',
      'Explain the board on screen',
      'What should I practise from this game?',
    ]) {
      expect(screen.getByRole('button', { name: chip })).toBeInTheDocument();
    }
  });

  it('a chip sends its question with the board and game, and shows the reply', async () => {
    ask.mockResolvedValue(answer('Play Nf3 next.'));
    render(<Harness analysis={analysisWith()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Assistant' }));
    fireEvent.click(screen.getByRole('button', { name: 'Explain the board on screen' }));
    expect(ask).toHaveBeenCalledWith(
      expect.objectContaining({ current: 0, band: '400-600', question: 'Explain the board on screen' }),
    );
    expect(await screen.findByText('Play Nf3 next.')).toBeInTheDocument();
    expect(screen.getByText('Written by your AI')).toBeInTheDocument();
  });

  it('shows the provider notice when the reply came from the engine after an error', async () => {
    ask.mockResolvedValue({
      text: 'Template.',
      source: 'engine',
      notice: 'Your AI key was rejected. Check it in AI settings.',
      discarded: false,
    });
    render(<Harness analysis={analysisWith()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Assistant' }));
    fireEvent.click(screen.getByRole('button', { name: 'Where did I go wrong?' }));
    expect(await screen.findByText('Your AI key was rejected. Check it in AI settings.')).toHaveAttribute('role', 'status');
  });

  it('labels each reply with the board it was asked about, and keeps that label when the board moves on', async () => {
    ask.mockResolvedValue(answer('Keep the centre.'));
    const { rerender } = render(<Harness analysis={analysisWith()} current={0} />);
    fireEvent.click(screen.getByRole('button', { name: 'Assistant' }));
    fireEvent.click(screen.getByRole('button', { name: 'Where did I go wrong?' }));
    expect(await screen.findByText('About the start position')).toBeInTheDocument();
    rerender(<Harness analysis={analysisWith()} current={3} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Your question' }), { target: { value: 'Next?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('About the board after move 2')).toBeInTheDocument();
    expect(screen.getByText('About the start position')).toBeInTheDocument();
  });

  it('announces a new answer in a status line', async () => {
    ask.mockResolvedValue(answer('Keep the centre.'));
    render(<Harness analysis={analysisWith()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Assistant' }));
    expect(screen.queryByText('New answer')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Where did I go wrong?' }));
    expect(await screen.findByText('New answer')).toHaveAttribute('role', 'status');
  });

  it('notes that the engine answered when the AI reply named a move outside the facts', async () => {
    ask.mockResolvedValue({ text: 'Template.', source: 'engine', notice: null, discarded: true });
    render(<Harness analysis={analysisWith()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Assistant' }));
    fireEvent.click(screen.getByRole('button', { name: 'Where did I go wrong?' }));
    expect(
      await screen.findByText("The AI answer named a move the engine didn't give, so this is the engine's answer."),
    ).toHaveAttribute('role', 'status');
  });

  it('shows no discarded note for an engine answer with no key or an error', async () => {
    ask.mockResolvedValue({ text: 'Template.', source: 'engine', notice: null, discarded: false });
    render(<Harness analysis={analysisWith()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Assistant' }));
    fireEvent.click(screen.getByRole('button', { name: 'Where did I go wrong?' }));
    expect(await screen.findByText('Built from the engine')).toBeInTheDocument();
    expect(screen.queryByText(/named a move the engine didn't give/)).not.toBeInTheDocument();
  });

  it('sends a typed question on submit', async () => {
    ask.mockResolvedValue(answer('Keep the centre.'));
    render(<Harness analysis={analysisWith()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Assistant' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Your question' }), { target: { value: '  What now?  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(ask).toHaveBeenCalledWith(expect.objectContaining({ question: 'What now?' })));
  });
});

describe('GameAssistant move links', () => {
  it('turns "move N" into a button that jumps to the position after the user’s move, and closes the panel', async () => {
    ask.mockResolvedValue(answer('Your slip was on move 2.'));
    render(<Harness analysis={analysisWith()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Assistant' }));
    fireEvent.click(screen.getByRole('button', { name: 'Where did I go wrong?' }));
    fireEvent.click(await screen.findByRole('button', { name: 'move 2' }));
    // The user is white: move 2 is the position after ply 3.
    expect(onJump).toHaveBeenCalledWith(3);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps "move N" as plain text when the game has no such move', async () => {
    ask.mockResolvedValue(answer('Your slip was on move 99.'));
    render(<Harness analysis={analysisWith()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Assistant' }));
    fireEvent.click(screen.getByRole('button', { name: 'Where did I go wrong?' }));
    expect(
      await screen.findByText((_, el) => el?.tagName === 'P' && el.textContent === 'Your slip was on move 99.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'move 99' })).not.toBeInTheDocument();
  });
});
