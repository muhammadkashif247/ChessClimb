import { parseMarkdownLite, type Inline } from '@/lib/markdown-lite';

function Spans({ inlines }: { inlines: Inline[] }) {
  return inlines.map((part, i) =>
    part.bold ? <strong key={i}>{part.text}</strong> : <span key={i}>{part.text}</span>,
  );
}

// Renders the markdown subset with React elements only (no HTML injection).
export function MarkdownLite({ source }: { source: string }) {
  return (
    <div className="flex flex-col gap-3 leading-relaxed">
      {parseMarkdownLite(source).map((block, i) =>
        block.kind === 'paragraph' ? (
          <p key={i}>
            <Spans inlines={block.inlines} />
          </p>
        ) : (
          <ul key={i} className="list-disc pl-5">
            {block.items.map((item, j) => (
              <li key={j}>
                <Spans inlines={item} />
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}
