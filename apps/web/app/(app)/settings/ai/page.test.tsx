import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { listModels } from '@/lib/ai/client';
import AiSettingsPage from './page';

vi.mock('@/lib/ai/client', () => ({ AiError: class extends Error {}, listModels: vi.fn() }));

describe('AI settings page', () => {
  it('explains where the key lives, naming the selected provider', () => {
    render(<AiSettingsPage />);
    expect(screen.getByText('Where your key lives')).toBeInTheDocument();
    expect(screen.getByText(/saved only in this browser, on this device/)).toBeInTheDocument();
    expect(screen.getByText(/goes straight from your browser to Groq/)).toBeInTheDocument();
    expect(screen.getByText(/private mode, or switch device/)).toBeInTheDocument();
    expect(screen.getByText('Set a spending limit on your Groq account.')).toBeInTheDocument();
  });

  it('says the key location once, not again in a second paragraph', () => {
    render(<AiSettingsPage />);
    expect(screen.queryByText(/Your key stays in this browser/)).not.toBeInTheDocument();
  });

  it('marks the provider default model as Recommended in the model list', async () => {
    window.localStorage.setItem('ccai:settings', JSON.stringify({ provider: 'groq', key: 'k', model: 'openai/gpt-oss-20b' }));
    vi.mocked(listModels).mockResolvedValue(['llama-x', 'openai/gpt-oss-20b']);
    render(<AiSettingsPage />);
    const select = await screen.findByRole('combobox', { name: /Model/ });
    expect(within(select).getByRole('option', { name: 'openai/gpt-oss-20b (Recommended)' })).toBeInTheDocument();
    expect(within(select).getByRole('option', { name: 'llama-x' })).toBeInTheDocument();
    window.localStorage.clear();
  });
});
