import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Notice } from './Notice';

describe('Notice', () => {
  it('is an alert for errors', () => {
    render(<Notice tone="error">Could not sync.</Notice>);
    expect(screen.getByRole('alert')).toHaveTextContent('Could not sync.');
  });

  it('is a polite status for info and success', () => {
    const { unmount } = render(<Notice tone="info">Synced 3 games.</Notice>);
    expect(screen.getByRole('status')).toHaveTextContent('Synced 3 games.');
    unmount();
    render(<Notice tone="success">Saved.</Notice>);
    expect(screen.getByRole('status')).toHaveTextContent('Saved.');
  });

  it('renders an optional action beside the message', () => {
    render(<Notice tone="info" action={<button type="button">Retry</button>}>Offline</Notice>);
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
