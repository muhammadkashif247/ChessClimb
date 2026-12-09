import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Bubble } from './CoachBubble';

describe('Bubble', () => {
  it('renders the coach reply as markdown', () => {
    render(<Bubble mine={false} label="Coach" text="Try **Nf5** first." />);
    expect(screen.getByText('Nf5').tagName).toBe('STRONG');
  });

  it('keeps the player message as plain text', () => {
    render(<Bubble mine label="You" text="**not bold**" />);
    expect(screen.getByText('**not bold**').tagName).toBe('SPAN');
  });
});
