import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EmptyState } from './EmptyState';

describe('EmptyState', () => {
  it('shows the title, hint and action', () => {
    render(<EmptyState title="No games yet" hint="Sync to get started." action={<a href="/me">Sync now</a>} />);
    expect(screen.getByText('No games yet')).toBeInTheDocument();
    expect(screen.getByText('Sync to get started.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sync now' })).toBeInTheDocument();
  });

  it('works with only a title', () => {
    render(<EmptyState title="Nothing here" />);
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
  });
});
