// Tiny markdown subset for generated lessons: paragraphs, **bold**, and "-" / "1." lists.
// Output is plain data. Components render it as text nodes, so nothing is ever parsed as HTML.

export type Inline = { text: string; bold: boolean };
export type Block = { kind: 'paragraph'; inlines: Inline[] } | { kind: 'list'; items: Inline[][] };

export function parseInline(line: string): Inline[] {
  // With a capture group, split puts the bold runs at odd indexes.
  return line
    .split(/\*\*([^*]+)\*\*/)
    .map((text, i) => ({ text, bold: i % 2 === 1 }))
    .filter((part) => part.text !== '');
}

const ITEM = /^(?:[-*]|\d+\.)\s+(.*)$/;

export function parseMarkdownLite(source: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: Inline[][] = [];

  const closeParagraph = () => {
    if (paragraph.length > 0) blocks.push({ kind: 'paragraph', inlines: parseInline(paragraph.join(' ')) });
    paragraph = [];
  };
  const closeList = () => {
    if (list.length > 0) blocks.push({ kind: 'list', items: list });
    list = [];
  };

  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    const item = ITEM.exec(line);
    if (item) {
      closeParagraph();
      list.push(parseInline(item[1]));
      continue;
    }
    closeList();
    if (line === '') closeParagraph();
    else paragraph.push(line);
  }
  closeParagraph();
  closeList();
  return blocks;
}
