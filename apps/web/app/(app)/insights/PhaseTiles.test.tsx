import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { DeepInsights } from '@/lib/types/deep';
import { PhaseTiles } from './PhaseTiles';

const stats = (accuracy: number) => ({ moves: 40, accuracy, mistakes: 1.2, blunders: 0.3 });
const phases: DeepInsights['phases'] = { opening: stats(90), middlegame: stats(70), endgame: stats(85) };

describe('PhaseTiles', () => {
  it('links each phase to its practice page', () => {
    render(<PhaseTiles phases={phases} />);
    const tiles = screen.getAllByRole('listitem');
    const practise = tiles.map((tile) => within(tile).getByRole('link', { name: 'Practice' }).getAttribute('href'));
    expect(practise).toEqual(['/openings', '/puzzles', '/endgames']);
  });
});
