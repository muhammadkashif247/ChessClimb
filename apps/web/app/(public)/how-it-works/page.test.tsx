import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import HowItWorksPage from './page';

describe('How ChessClimb works page', () => {
  it.each(['Your games', 'Analysis', 'Training', 'AI coach', 'Your data', 'Signing in on another device'])(
    'has the %s section',
    (title) => {
      render(<HowItWorksPage />);
      expect(screen.getByRole('heading', { level: 2, name: title })).toBeInTheDocument();
    },
  );

  it('has the title and keeps the key in this browser', () => {
    render(<HowItWorksPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'How ChessClimb works' })).toBeInTheDocument();
    expect(screen.getByText(/goes only to your provider/)).toBeInTheDocument();
  });
});
