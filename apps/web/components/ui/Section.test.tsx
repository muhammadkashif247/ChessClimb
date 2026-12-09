import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Section } from './Section';

describe('Section', () => {
  it('names the region after its heading', () => {
    render(
      <Section title="Your top habits">
        <p>Hung a piece</p>
      </Section>,
    );
    expect(screen.getByRole('region', { name: 'Your top habits' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Your top habits' })).toBeInTheDocument();
  });

  it('uses the card surface, and the muted tone adds the tinted background', () => {
    const { rerender } = render(<Section title="A">x</Section>);
    expect(screen.getByRole('region', { name: 'A' })).toHaveClass('card');
    expect(screen.getByRole('region', { name: 'A' })).not.toHaveClass('bg-surface-2');
    rerender(
      <Section title="A" tone="muted">
        x
      </Section>,
    );
    expect(screen.getByRole('region', { name: 'A' })).toHaveClass('bg-surface-2');
  });

  it('renders the action next to an untitled section without a region label', () => {
    render(<Section action={<a href="/more">See all</a>}>body</Section>);
    expect(screen.getByRole('link', { name: 'See all' })).toBeInTheDocument();
    expect(screen.queryByRole('region')).toBeNull();
  });
});
