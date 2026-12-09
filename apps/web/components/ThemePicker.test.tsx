import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clientApi } from '@/lib/client-api';
import { ThemePicker } from './ThemePicker';

vi.mock('@/lib/client-api', () => ({ clientApi: vi.fn() }));

function options(): string[] {
  return screen.getAllByRole('option').map((o) => o.textContent ?? '');
}

describe('ThemePicker for your own puzzles', () => {
  beforeEach(() => {
    vi.mocked(clientApi).mockReset();
    vi.mocked(clientApi).mockResolvedValue({
      items: [
        { theme: 'hangingPiece', count: 9 },
        { theme: 'opening', count: 4 },
      ],
    });
  });

  it('lists all your puzzles, then your own themes with counts', async () => {
    render(<ThemePicker source="own" value="" disabled={false} onChange={() => undefined} />);
    await waitFor(() => expect(options()).toHaveLength(3));
    expect(clientApi).toHaveBeenCalledWith('/puzzles/themes?source=own');
    expect(options()).toEqual(['All your puzzles', 'Hanging pieces (9)', 'Opening mistakes (4)']);
  });

  it('reports the picked own theme', async () => {
    const onChange = vi.fn();
    render(<ThemePicker source="own" value="" disabled={false} onChange={onChange} />);
    await waitFor(() => expect(options()).toHaveLength(3));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'opening' } });
    expect(onChange).toHaveBeenCalledWith('opening');
  });

  it('keeps just the default option when the themes cannot load', async () => {
    vi.mocked(clientApi).mockRejectedValue(new Error('offline'));
    render(<ThemePicker source="own" value="" disabled={false} onChange={() => undefined} />);
    await waitFor(() => expect(clientApi).toHaveBeenCalled());
    expect(options()).toEqual(['All your puzzles']);
  });
});

describe('ThemePicker for library puzzles', () => {
  it('keeps the library list and never asks for own themes', () => {
    render(<ThemePicker source="library" value="" disabled={false} onChange={() => undefined} />);
    expect(options()[0]).toBe('My weaknesses');
    expect(options()).toContain('Hanging piece');
    expect(clientApi).not.toHaveBeenCalled();
  });
});
