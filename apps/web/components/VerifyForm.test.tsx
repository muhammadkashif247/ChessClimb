import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { loadVerification } from '@/lib/verification';
import { VerifyForm } from './VerifyForm';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => ({ get: () => 'vid-1' }),
}));
vi.mock('@/lib/verification', () => ({ loadVerification: vi.fn() }));

describe('VerifyForm explainer', () => {
  it('explains the code, its 30 minute life and the chess.com delay', () => {
    vi.mocked(loadVerification).mockReturnValue({
      verification_id: 'vid-1',
      code: 'CC-1234',
      username: 'someone',
      expires_at: new Date(Date.now() + 30 * 60_000).toISOString(),
    });
    render(<VerifyForm />);
    expect(screen.getByText('Why a code in your Location?')).toBeInTheDocument();
    expect(screen.getByText(/without asking for your password/)).toBeInTheDocument();
    expect(screen.getByText(/You can clear the Location field once you're signed in/)).toBeInTheDocument();
    expect(screen.getByText('The code works for 30 minutes.')).toBeInTheDocument();
    expect(screen.getByText(/Code expires at \d/)).toBeInTheDocument();
    expect(screen.getByText(/chess.com can take a moment to show changes/)).toBeInTheDocument();
  });
});
