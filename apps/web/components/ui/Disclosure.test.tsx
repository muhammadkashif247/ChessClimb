import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Disclosure } from './Disclosure';

describe('Disclosure', () => {
  it('uses a native details element that starts closed', () => {
    const { container } = render(
      <Disclosure summary="More detail">
        <p>Openings table</p>
      </Disclosure>,
    );
    const details = container.querySelector('details');
    expect(details).not.toBeNull();
    expect(details).not.toHaveAttribute('open');
    expect(screen.getByText('More detail').tagName).toBe('SUMMARY');
    expect(screen.getByText('Openings table')).toBeInTheDocument();
  });
});
