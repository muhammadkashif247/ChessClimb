import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import LoginPage from './page';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

describe('Login page', () => {
  it('says what ChessClimb uses, with no password and a link to how it works', () => {
    render(<LoginPage />);
    expect(screen.getByRole('heading', { name: 'What ChessClimb uses' })).toBeInTheDocument();
    expect(screen.getByText('Your public chess.com games and profile.')).toBeInTheDocument();
    expect(screen.getByText('No password.')).toBeInTheDocument();
    expect(screen.getByText('Your training data is stored to coach you.')).toBeInTheDocument();
    expect(screen.getByText('You can delete everything from More at any time.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'How ChessClimb works' })).toHaveAttribute('href', '/how-it-works');
  });
});
