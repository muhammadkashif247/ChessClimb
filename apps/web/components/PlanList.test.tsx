import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PlanList } from './PlanList';

const item = (done: number, target: number, title = 'Puzzles') => ({
  kind: 'puzzles' as const,
  title,
  done,
  target,
});

describe('PlanList counts', () => {
  it('never shows more done than the target', () => {
    render(<PlanList items={[item(7, 5)]} />);
    expect(screen.getByText('Done')).toBeInTheDocument();
    expect(screen.queryByText(/7 of/)).toBeNull();
  });

  it('never shows a negative done count', () => {
    render(<PlanList items={[item(-2, 5)]} />);
    expect(screen.getByText('0 of 5')).toBeInTheDocument();
  });
});

describe('PlanList progress', () => {
  it('marks the first undone row as up next', () => {
    render(<PlanList items={[item(5, 5, 'First'), item(0, 3, 'Second'), item(0, 2, 'Third')]} />);
    expect(screen.getAllByText('Up next')).toHaveLength(1);
    expect(screen.getByText('1 of 3 done')).toBeInTheDocument();
  });

  it('shows only the first three items in welcome-back mode', () => {
    const items = [item(0, 1, 'A'), item(0, 1, 'B'), item(0, 1, 'C'), item(0, 1, 'D'), item(0, 1, 'E')];
    render(<PlanList items={items} welcomeBack />);
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.queryByText('D')).toBeNull();
  });

  it('says the plan is complete when every item is done', () => {
    render(<PlanList items={[item(1, 1), item(2, 2)]} />);
    expect(screen.getByText('Plan complete. Nice work!')).toBeInTheDocument();
    expect(screen.queryByText('Up next')).toBeNull();
  });
});

describe('PlanList reason', () => {
  it('shows the reason under the title when the item has one', () => {
    render(<PlanList items={[{ ...item(0, 1, 'Lesson'), kind: 'lesson', reason: 'Because you hung a piece' }]} />);
    expect(screen.getByText('Because you hung a piece')).toBeInTheDocument();
  });

  it('shows no reason line when the item has none', () => {
    render(<PlanList items={[item(0, 1, 'Puzzles')]} />);
    expect(screen.queryByText(/Because/)).toBeNull();
  });
});
