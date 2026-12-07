import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MarkdownLite } from '@/components/MarkdownLite';
import { parseMarkdownLite } from './markdown-lite';

describe('parseMarkdownLite', () => {
  it('splits paragraphs on blank lines and joins wrapped lines', () => {
    const blocks = parseMarkdownLite('First line\nstill first.\n\nSecond.');
    expect(blocks).toEqual([
      { kind: 'paragraph', inlines: [{ text: 'First line still first.', bold: false }] },
      { kind: 'paragraph', inlines: [{ text: 'Second.', bold: false }] },
    ]);
  });

  it('reads **bold** runs and "-" or numbered lists', () => {
    const blocks = parseMarkdownLite('Use **two** rules:\n- Ask **first**\n- Then act\n\n1. One\n2. Two');
    expect(blocks[0]).toEqual({
      kind: 'paragraph',
      inlines: [
        { text: 'Use ', bold: false },
        { text: 'two', bold: true },
        { text: ' rules:', bold: false },
      ],
    });
    expect(blocks[1]).toMatchObject({ kind: 'list' });
    expect(blocks[1]).toMatchObject({ items: [expect.any(Array), expect.any(Array)] });
    expect(blocks[2]).toMatchObject({ kind: 'list' });
  });
});

describe('MarkdownLite rendering', () => {
  it('renders HTML in the source as text, never as elements', () => {
    const source = '<img src=x onerror="alert(1)"> <script>alert(2)</script> **bold**';
    const { container } = render(<MarkdownLite source={source} />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    expect(container.textContent).toContain('<script>alert(2)</script>');
    expect(container.querySelector('strong')?.textContent).toBe('bold');
  });

  it('renders lists as list items', () => {
    const { container } = render(<MarkdownLite source={'- a\n- b'} />);
    expect(container.querySelectorAll('li')).toHaveLength(2);
  });
});
