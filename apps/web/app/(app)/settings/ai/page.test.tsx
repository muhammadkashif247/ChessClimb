import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import AiSettingsPage from './page';

describe('AI settings page', () => {
  it('explains where the key lives, naming the selected provider', () => {
    render(<AiSettingsPage />);
    expect(screen.getByText('Where your key lives')).toBeInTheDocument();
    expect(screen.getByText(/saved only in this browser, on this device/)).toBeInTheDocument();
    expect(screen.getByText(/goes straight from your browser to Groq/)).toBeInTheDocument();
    expect(screen.getByText(/private mode, or switch device/)).toBeInTheDocument();
    expect(screen.getByText('Set a spending limit on your Groq account.')).toBeInTheDocument();
  });

  it('says the key location once, not again in a second paragraph', () => {
    render(<AiSettingsPage />);
    expect(screen.queryByText(/Your key stays in this browser/)).not.toBeInTheDocument();
  });
});
