import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InstallButton } from './InstallButton';

function offerInstall() {
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt: vi.fn().mockResolvedValue(undefined),
  });
  act(() => {
    window.dispatchEvent(event);
  });
  return event;
}

describe('InstallButton', () => {
  beforeEach(() => window.localStorage.clear());

  it('stays hidden until the browser offers an install', () => {
    render(<InstallButton />);
    expect(screen.queryByRole('button', { name: 'Install app' })).not.toBeInTheDocument();
  });

  it('shows the install button once offered, and hides it when dismissed', () => {
    render(<InstallButton />);
    offerInstall();
    expect(screen.getByRole('button', { name: 'Install app' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hide the install button' }));
    expect(screen.queryByRole('button', { name: 'Install app' })).not.toBeInTheDocument();
    expect(window.localStorage.getItem('cc:install:dismissed')).toBe('1');
  });

  it('stays hidden after a reload when it was dismissed before', () => {
    window.localStorage.setItem('cc:install:dismissed', '1');
    const { unmount } = render(<InstallButton />);
    unmount();
    render(<InstallButton />);
    offerInstall();
    expect(screen.queryByRole('button', { name: 'Install app' })).not.toBeInTheDocument();
  });

  it('starts the browser install dialog when clicked', () => {
    render(<InstallButton />);
    const event = offerInstall();
    fireEvent.click(screen.getByRole('button', { name: 'Install app' }));
    expect(event.prompt).toHaveBeenCalledTimes(1);
  });

  it('hides once the app is installed', () => {
    render(<InstallButton />);
    offerInstall();
    act(() => {
      window.dispatchEvent(new Event('appinstalled'));
    });
    expect(screen.queryByRole('button', { name: 'Install app' })).not.toBeInTheDocument();
  });
});
