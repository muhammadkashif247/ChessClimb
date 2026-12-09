import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Stat } from './Stat';

describe('Stat', () => {
  it('shows a subtle label above a large semibold value', () => {
    render(<Stat label="Rating" value={467} hint="33 to go" />);
    expect(screen.getByText('Rating')).toHaveClass('text-sm', 'text-subtle');
    expect(screen.getByText('467')).toHaveClass('text-2xl', 'font-semibold');
    expect(screen.getByText('33 to go')).toBeInTheDocument();
  });
});
