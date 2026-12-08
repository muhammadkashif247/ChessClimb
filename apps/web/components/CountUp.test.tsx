import { render, screen, waitFor } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CountUp } from './CountUp';

function stubMotion(reduced: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: reduced, addListener() {}, removeListener() {} })),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('CountUp', () => {
  it('renders the final value on the server', () => {
    expect(renderToStaticMarkup(<CountUp to={1234} />)).toContain('1,234');
  });

  it('shows the final value at once under reduced motion', () => {
    stubMotion(true);
    render(<CountUp to={1234} from={0} />);
    expect(screen.getByText('1,234')).toBeInTheDocument();
  });

  it('counts up to the final value when motion is allowed', async () => {
    stubMotion(false);
    render(<CountUp to={42} ms={50} />);
    await waitFor(() => expect(screen.getByText('42')).toBeInTheDocument(), { timeout: 2000 });
  });
});
