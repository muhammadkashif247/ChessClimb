import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Sparkline } from './Sparkline';

describe('Sparkline', () => {
  it('draws a path through three or more points', () => {
    const { container } = render(<Sparkline values={[900, 950, 920]} label="Trend" />);
    const d = container.querySelector('path')?.getAttribute('d') ?? '';
    expect(d.startsWith('M')).toBe(true);
    expect(d.match(/L/g)).toHaveLength(2);
  });

  it('draws a dot, not a path, for a single value', () => {
    const { container } = render(<Sparkline values={[900]} label="Trend" />);
    expect(container.querySelector('path')).toBeNull();
    expect(container.querySelector('circle')).not.toBeNull();
  });

  it('renders an empty chart for no values', () => {
    const { container } = render(<Sparkline values={[]} label="Trend" />);
    expect(container.querySelector('path')).toBeNull();
    expect(container.querySelector('circle')).toBeNull();
  });
});
