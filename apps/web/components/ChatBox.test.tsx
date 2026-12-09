import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatBox } from './ChatBox';
import { clientApi } from '@/lib/client-api';
import { AiError } from '@/lib/ai/client';
import { sendCoachMessage } from '@/lib/ai/coach';
import { getSettings } from '@/lib/ai/settings';
import { coachFacts } from './train-engine';
import type { CoachContext } from '@/lib/types';

vi.mock('@/lib/client-api', () => ({ clientApi: vi.fn() }));
vi.mock('@/lib/ai/settings', () => ({ getSettings: vi.fn() }));
vi.mock('@/lib/ai/coach', () => ({ sendCoachMessage: vi.fn() }));
vi.mock('./train-engine', () => ({ coachFacts: vi.fn() }));

const CTX: CoachContext = {
  band: '400-600',
  rating: 488,
  target: 500,
  weakness_top: [],
  goals: [],
  recent_games: [],
  worst_moves: [],
  opening_mistakes: [],
};
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const keyed = () => vi.mocked(getSettings).mockReturnValue({ provider: 'groq', key: 'k', model: 'm' });

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  vi.mocked(clientApi).mockResolvedValue(CTX);
});

describe('ChatBox', () => {
  it('shows the key notice instead of the chat without a key', async () => {
    vi.mocked(getSettings).mockReturnValue(null);
    render(<ChatBox />);
    expect(await screen.findByRole('heading', { name: 'Add your own AI key' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'AI settings' })).toHaveAttribute('href', '/settings/ai');
    expect(screen.queryByRole('textbox', { name: 'Message' })).toBeNull();
    expect(clientApi).not.toHaveBeenCalled();
  });

  it('sends a message with the coach context and no engine facts when no FEN is given', async () => {
    keyed();
    vi.mocked(sendCoachMessage).mockResolvedValue('Keep your pieces guarded.');
    render(<ChatBox />);
    fireEvent.change(await screen.findByRole('textbox', { name: 'Message' }), { target: { value: 'Help me' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(sendCoachMessage).toHaveBeenCalledWith(CTX, 'Help me', undefined));
    expect(clientApi).toHaveBeenCalledWith('/coach/context');
    expect(coachFacts).not.toHaveBeenCalled();
  });

  it('adds engine facts for a valid FEN', async () => {
    keyed();
    vi.mocked(coachFacts).mockResolvedValue({ best_san: 'e4', eval: '+0.3', pv_san: ['e4'] });
    vi.mocked(sendCoachMessage).mockResolvedValue('ok');
    render(<ChatBox />);
    fireEvent.change(await screen.findByRole('textbox', { name: 'Message' }), { target: { value: 'Why?' } });
    fireEvent.change(screen.getByRole('textbox', { name: /Attach a position/ }), { target: { value: START } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() =>
      expect(sendCoachMessage).toHaveBeenCalledWith(CTX, 'Why?', { best_san: 'e4', eval: '+0.3', pv_san: ['e4'] }),
    );
  });

  it('refuses an invalid FEN without calling the coach', async () => {
    keyed();
    render(<ChatBox />);
    fireEvent.change(await screen.findByRole('textbox', { name: 'Message' }), { target: { value: 'Why?' } });
    fireEvent.change(screen.getByRole('textbox', { name: /Attach a position/ }), { target: { value: 'not a fen' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('not a valid FEN');
    expect(sendCoachMessage).not.toHaveBeenCalled();
  });

  it('shows a friendly error, keeps the draft and the history when the provider fails', async () => {
    keyed();
    vi.mocked(sendCoachMessage).mockRejectedValue(new AiError('http', 429));
    render(<ChatBox />);
    fireEvent.change(await screen.findByRole('textbox', { name: 'Message' }), { target: { value: 'Hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('busy or out of quota');
    expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue('Hello');
    expect(screen.getByText('Ask a question to start.')).toBeInTheDocument();
  });

  it('shows the list of saved turns from the chat history', async () => {
    keyed();
    window.localStorage.setItem('ccai:chat', JSON.stringify([{ role: 'user', content: 'Earlier question' }]));
    render(<ChatBox />);
    expect(await screen.findByText('Earlier question')).toBeInTheDocument();
  });
});
