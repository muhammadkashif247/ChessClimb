import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ListRow } from './ListRow';

describe('ListRow', () => {
  it('renders a plain row without a link when no href is given', () => {
    render(<ListRow title="Lessons" meta="Spotting tactics · 400–600" trailing="3 left" />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('Lessons')).toBeInTheDocument();
    expect(screen.getByText('Spotting tactics · 400–600')).toHaveClass('text-sm', 'text-subtle');
    expect(screen.getByText('3 left')).toBeInTheDocument();
  });

  it('makes the whole row one link when href is given', () => {
    render(<ListRow href="/lessons" title="Lessons" meta="Spotting tactics" />);
    const link = screen.getByRole('link', { name: /Lessons/ });
    expect(link).toHaveAttribute('href', '/lessons');
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('opens external rows in a new tab with an announced hint', () => {
    render(<ListRow href="https://example.test/t" external title="Tutorial" />);
    const link = screen.getByRole('link', { name: /Tutorial.*opens in a new tab/ });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });
});

describe('ListRow layout', () => {
  it('lets long titles and meta wrap inside their column instead of overflowing', () => {
    render(<ListRow title="https://example.test/a/very/long/path" meta="Opening name" />);
    expect(screen.getByText('https://example.test/a/very/long/path')).toHaveClass('min-w-0', 'break-words');
    expect(screen.getByText('Opening name')).toHaveClass('min-w-0', 'break-words');
  });
});
