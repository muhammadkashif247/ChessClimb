import Link from 'next/link';
import { clampCount } from '@/lib/progress';
import type { PlanItem } from '@/lib/types';

const EXTERNAL = /^https?:\/\//;
const LINK_CLASS = 'font-semibold underline-offset-4 hover:underline';

// Internal links stay in the app. External ones open in a new tab and say so for screen readers.
function ItemTitle({ title, href }: { title: string; href?: string }) {
  if (!href) return <p className="font-semibold">{title}</p>;
  if (EXTERNAL.test(href)) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
        {title}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    );
  }
  return (
    <Link href={href} className={LINK_CLASS}>
      {title}
    </Link>
  );
}

export function PlanList({ items }: { items: PlanItem[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {items.map((item, i) => {
        const done = item.done >= item.target;
        return (
          <li key={`${item.kind}-${i}`} className="card flex items-start gap-3">
            <span
              aria-hidden="true"
              className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-sm font-bold ${
                done ? 'border-accent bg-accent text-accent-ink' : 'border-line'
              }`}
            >
              {done ? '✓' : ''}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <ItemTitle title={item.title} href={item.href ?? item.url} />
              <p className="text-sm text-subtle">
                {done ? 'Done' : `${clampCount(item.done, item.target)} of ${item.target}`}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
