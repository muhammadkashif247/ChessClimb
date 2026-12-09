import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SourceNote } from './SourceNote';

describe('SourceNote', () => {
  it('names the user AI or the game-built template in plain words', () => {
    const { rerender } = render(<SourceNote source="ai" />);
    expect(screen.getByText('Written by your AI')).toBeInTheDocument();
    rerender(<SourceNote source="template" />);
    expect(screen.getByText('Built from your game')).toBeInTheDocument();
  });
});
