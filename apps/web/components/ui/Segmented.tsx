import Link from 'next/link';
import { cx } from './cx';

export type SegmentOption = { value: string; label: string };

type Props = {
  options: SegmentOption[];
  value: string;
  label?: string;
  // Either a button per option calling onChange, or a link per option from hrefOf.
  onChange?: (value: string) => void;
  hrefOf?: (value: string) => string;
};

const SEGMENT = 'inline-flex min-h-10 items-center rounded-md px-3 py-1.5 text-sm font-medium';

// A row of filters. The current one is marked with aria-pressed (buttons) or aria-current (links).
export function Segmented({ options, value, label, onChange, hrefOf }: Props) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1 rounded-lg border border-line bg-surface p-1">
      {options.map((option) => {
        const active = option.value === value;
        const classes = cx(SEGMENT, active ? 'bg-accent-soft text-accent' : 'text-subtle hover:bg-surface-2');
        if (hrefOf) {
          return (
            <Link key={option.value} href={hrefOf(option.value)} aria-current={active ? 'page' : undefined} className={classes}>
              {option.label}
            </Link>
          );
        }
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange?.(option.value)}
            className={classes}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
