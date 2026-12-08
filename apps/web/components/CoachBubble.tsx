import Link from 'next/link';
import type { ActionRef } from '@/lib/ai/actions';

function Actions({ actions }: { actions: ActionRef[] }) {
  if (actions.length === 0) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {actions.map((a) => (
        <Link key={a.id} href={a.href} className="btn text-sm">
          {a.label}
        </Link>
      ))}
    </div>
  );
}

// One chat bubble: the player's on the right in accent, the coach's on the left as a card.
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
      className={`max-w-[90%] whitespace-pre-wrap rounded-2xl ${
        mine ? 'self-end bg-accent px-4 py-3 text-white' : 'card self-start'
      }`}
    >
      <span className={`mb-1 block text-xs font-semibold ${mine ? 'text-white/80' : 'text-subtle'}`}>{label}</span>
      {text}
      {note && <span className="mt-1 block text-xs text-subtle">{note}</span>}
      <Actions actions={actions} />
    </li>
  );
}
