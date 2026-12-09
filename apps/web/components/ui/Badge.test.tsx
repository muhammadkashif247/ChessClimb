import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Badge } from './Badge';

describe('Badge', () => {
  it('uses the neutral tone by default', () => {
    render(<Badge>New</Badge>);
    expect(screen.getByText('New')).toHaveClass('bg-surface-2', 'text-subtle');
  });

  it('uses the accent tone when asked', () => {
    render(<Badge tone="accent">Recommended</Badge>);
    expect(screen.getByText('Recommended')).toHaveClass('bg-accent-soft', 'text-accent');
  });
});
