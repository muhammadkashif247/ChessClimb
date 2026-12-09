import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Segmented } from './Segmented';

const options = [
  { value: 'all', label: 'All' },
  { value: 'losses', label: 'Losses' },
];

describe('Segmented', () => {
  it('marks the current button with aria-pressed and reports the picked value', () => {
    const onChange = vi.fn();
    render(<Segmented label="Filter games" options={options} value="all" onChange={onChange} />);
    expect(screen.getByRole('group', { name: 'Filter games' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Losses' })).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Losses' }));
    expect(onChange).toHaveBeenCalledWith('losses');
  });

  it('renders links from hrefOf and marks the current one with aria-current', () => {
    render(<Segmented options={options} value="losses" hrefOf={(v) => `/games?filter=${v}`} />);
    expect(screen.getByRole('link', { name: 'Losses' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'All' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: 'All' })).toHaveAttribute('href', '/games?filter=all');
  });
});
