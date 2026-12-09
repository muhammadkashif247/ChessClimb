import Link from 'next/link';
import type { ReactNode } from 'react';
import { cx } from './cx';

type Props = {
  title: ReactNode;
  meta?: ReactNode;
  trailing?: ReactNode;
  leading?: ReactNode;
  href?: string;
  external?: boolean;
};

const ROW = 'flex min-h-12 items-center gap-3 py-3';

const Chevron = () => (
  <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 shrink-0 text-faint">
    <path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

function Body({ title, meta, trailing, leading, linked }: Omit<Props, 'href' | 'external'> & { linked: boolean }) {
  return (
    <>
      {leading && <span className="flex shrink-0 items-center">{leading}</span>}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="min-w-0 break-words font-semibold text-ink">{title}</span>
        {meta && <span className="min-w-0 break-words text-sm text-subtle">{meta}</span>}
      </span>
      {trailing && <span className="flex shrink-0 items-center gap-2 text-sm text-subtle">{trailing}</span>}
      {linked && <Chevron />}
    </>
  );
}

// One row in a list. When linked, the whole row is the single interactive element.
export function ListRow({ href, external, ...content }: Props) {
  if (href === undefined) {
    return (
      <div className={cx(ROW, 'px-1')}>
        <Body {...content} linked={false} />
      </div>
    );
  }
  const classes = cx(ROW, 'rounded-md px-1 hover:bg-surface-2');
  if (external) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={classes}>
        <Body {...content} linked />
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    );
  }
  return (
    <Link href={href} className={classes}>
      <Body {...content} linked />
    </Link>
  );
}
