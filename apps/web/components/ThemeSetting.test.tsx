import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { THEME_KEY } from '@/lib/theme';
import { ThemeSetting } from './ThemeSetting';

function stubOs(dark: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: () => ({ matches: dark, addEventListener() {}, removeEventListener() {} }),
  });
}

function pressed(name: string) {
  return screen.getByRole('button', { name }).getAttribute('aria-pressed');
}

describe('ThemeSetting', () => {
  beforeEach(() => {
    localStorage.removeItem(THEME_KEY);
    delete document.documentElement.dataset.theme;
    stubOs(false);
  });
  afterEach(() => {
    localStorage.removeItem(THEME_KEY);
  });

  it('offers System, Light and Dark under Appearance, with System chosen by default', () => {
    render(<ThemeSetting />);
    expect(screen.getByText('Appearance')).toBeInTheDocument();
    expect(pressed('System')).toBe('true');
    expect(pressed('Light')).toBe('false');
    expect(pressed('Dark')).toBe('false');
  });

  it('shows the saved choice after mount', () => {
    localStorage.setItem(THEME_KEY, 'dark');
    render(<ThemeSetting />);
    expect(pressed('Dark')).toBe('true');
    expect(pressed('System')).toBe('false');
  });

  it('saves and applies a choice', () => {
    render(<ThemeSetting />);
    fireEvent.click(screen.getByRole('button', { name: 'Dark' }));
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(pressed('Dark')).toBe('true');
  });
});
