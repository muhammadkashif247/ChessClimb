import type { ActionRef } from '@/lib/ai/actions';
import { MarkdownLite } from './MarkdownLite';
import { Button } from '@/components/ui';

function Actions({ actions }: { actions: ActionRef[] }) {
  if (actions.length === 0) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {actions.map((a) => (
        <Button key={a.id} href={a.href} className="text-sm">
          {a.label}
        </Button>
      ))}
    </div>
  );
}

// One chat bubble: the player's on the right in accent, plain text. The coach's on the left as a card, rendered
// with MarkdownLite (spec 16 §1.6).
export function Bubble({
  mine,
  label,
  text,
  note,
  actions = [],
}: {
  mine: boolean;
  label: string;
  text: string;
  note?: string;
  actions?: ActionRef[];
}) {
  return (
    <li
      className={`max-w-[90%] break-words rounded-2xl ${
        mine ? 'self-end bg-accent-solid px-4 py-3 text-accent-ink' : 'card self-start'
      }`}
    >
      <span className={`mb-1 block text-xs font-semibold ${mine ? 'text-accent-ink/80' : 'text-subtle'}`}>{label}</span>
      {mine ? <span className="whitespace-pre-wrap">{text}</span> : <MarkdownLite source={text} />}
      {note && <span className="mt-1 block text-xs text-subtle">{note}</span>}
      <Actions actions={actions} />
    </li>
  );
}
