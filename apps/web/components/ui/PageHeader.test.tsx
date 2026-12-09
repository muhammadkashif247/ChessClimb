import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Page } from './Page';
import { PageHeader } from './PageHeader';

describe('PageHeader', () => {
  it('renders one h1 with the subtitle and action', () => {
    render(
      <Page>
        <PageHeader title="Today" subtitle="Your plan for the day" action={<a href="/x">Help</a>} />
      </Page>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument();
    expect(screen.getByText('Your plan for the day')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Help' })).toBeInTheDocument();
  });

  it('works without a subtitle', () => {
    render(<PageHeader title="Progress" />);
    expect(screen.getByRole('heading', { name: 'Progress' })).toBeInTheDocument();
  });
});
