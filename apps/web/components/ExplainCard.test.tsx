import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { explainMove } from '@/lib/ai/explain';
import { SETTINGS_KEY } from '@/lib/ai/settings';
import { clientApi } from '@/lib/client-api';
import type { ExplainFacts } from '@/lib/types';
import { ExplainCard } from './ExplainCard';

vi.mock('@/lib/client-api', () => ({ clientApi: vi.fn() }));
vi.mock('@/lib/ai/explain', () => ({ explainMove: vi.fn() }));

const facts: ExplainFacts = {
  fen: 'x',
  board_ascii: '',
  side: 'white',
  move_number: 3,
  played_san: 'Nf3',
  best_san: 'd4',
  pv_san: ['d4'],
  eval_before: '+0.2',
  eval_after: '-2.5',
  label: 'mistake',
  tags: [],
  player_band: '400-1000',
};
const explanation = { summary: 'S', what_went_wrong: 'W', better_idea: 'B', habit_tip: 'H' };

afterEach(() => {
  window.localStorage.removeItem(SETTINGS_KEY);
  vi.clearAllMocks();
});

// Each test uses its own game id: the explanation cache lives for the whole module.
describe('ExplainCard', () => {
  it('loads facts from the server and shows the template tag with an AI key link when there is no key', async () => {
    vi.mocked(clientApi).mockResolvedValueOnce(facts);
    vi.mocked(explainMove).mockResolvedValueOnce({ explanation, source: 'template' });
    render(<ExplainCard gameId="g-template" ply={4} />);

    fireEvent.click(screen.getByRole('button', { name: 'Explain this move' }));

    expect(await screen.findByText('Template')).toBeInTheDocument();
    expect(clientApi).toHaveBeenCalledWith('/games/g-template/facts/4');
    expect(explainMove).toHaveBeenCalledWith(facts);
    expect(screen.getByRole('link', { name: 'Add your AI key' })).toHaveAttribute('href', '/settings/ai');
  });

  it('shows the AI tag and no key link when an AI explanation came back', async () => {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({ provider: 'groq', key: 'k', model: 'm' }));
    vi.mocked(clientApi).mockResolvedValueOnce(facts);
    vi.mocked(explainMove).mockResolvedValueOnce({ explanation, source: 'ai' });
    render(<ExplainCard gameId="g-ai" ply={4} />);

    fireEvent.click(screen.getByRole('button', { name: 'Explain this move' }));

    expect(await screen.findByText('AI')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Add your AI key' })).toBeNull();
  });

  it('shows an error when the facts cannot load', async () => {
    vi.mocked(clientApi).mockRejectedValueOnce(new Error('boom'));
    render(<ExplainCard gameId="g-error" ply={4} />);

    fireEvent.click(screen.getByRole('button', { name: 'Explain this move' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('could not load');
  });
});
