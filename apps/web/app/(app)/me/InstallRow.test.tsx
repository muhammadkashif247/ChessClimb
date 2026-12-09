import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { InstallRow } from './InstallRow';

describe('InstallRow', () => {
  it('has no install row until the browser offers one', () => {
    render(<InstallRow />);
    expect(screen.queryByRole('button', { name: 'Install app' })).not.toBeInTheDocument();
  });

  it('offers the install on Me once the browser has offered it, and starts the prompt', () => {
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: vi.fn().mockResolvedValue(undefined),
    });
    act(() => {
      window.dispatchEvent(event);
    });
    render(<InstallRow />);
    fireEvent.click(screen.getByRole('button', { name: 'Install app' }));
    expect(event.prompt).toHaveBeenCalledTimes(1);
  });
});
