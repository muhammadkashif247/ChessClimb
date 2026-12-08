import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NameSquareForm } from './NameSquareForm';

describe('NameSquareForm', () => {
  it('is a labelled, autofocused box that does not autocomplete', () => {
    render(<NameSquareForm onGuess={vi.fn()} />);
    const box = screen.getByLabelText('Square name');
    expect(document.activeElement).toBe(box);
    expect(box.getAttribute('autocomplete')).toBe('off');
  });

  it('sends the typed guess on Enter and clears the box', () => {
    const onGuess = vi.fn();
    render(<NameSquareForm onGuess={onGuess} />);
    const box = screen.getByLabelText('Square name') as HTMLInputElement;
    fireEvent.change(box, { target: { value: ' E4 ' } });
    fireEvent.submit(box.closest('form')!);
    expect(onGuess).toHaveBeenCalledWith(' E4 ');
    expect(box.value).toBe('');
  });

  it('ignores an empty or blank submit', () => {
    const onGuess = vi.fn();
    render(<NameSquareForm onGuess={onGuess} />);
    const box = screen.getByLabelText('Square name');
    fireEvent.submit(box.closest('form')!);
    fireEvent.change(box, { target: { value: '   ' } });
    fireEvent.submit(box.closest('form')!);
    expect(onGuess).not.toHaveBeenCalled();
  });
});
