import { Badge, Disclosure, EmptyState, ListRow, Notice, Section } from '@/components/ui';
import { clampCount, isItemDone, itemHref, visiblePlan } from '@/lib/progress';
import type { PlanItem } from '@/lib/types';

const EXTERNAL = /^https?:\/\//;
const FIRST_SHOWN = 3;

const CHECK = (
  <svg aria-hidden="true" viewBox="0 0 16 16" className="size-5 shrink-0 text-accent">
    <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

function PlanRow({ item, upNext }: { item: PlanItem; upNext: boolean }) {
  const done = isItemDone(item);
  const href = itemHref(item);
  const progress = done ? 'Done' : `${clampCount(item.done, item.target)} of ${item.target}`;
  return (
    <ListRow
      href={href}
      external={href !== undefined && EXTERNAL.test(href)}
      leading={done ? CHECK : undefined}
      title={item.title}
      meta={
        <>
          {item.reason && <span className="block">{item.reason}</span>}
          <span className="block">{progress}</span>
        </>
      }
      trailing={upNext ? <Badge tone="accent">Up next</Badge> : undefined}
    />
  );
}

// Today's plan: the first three items, the rest behind a disclosure. Finished plans get a check and one line.
export function PlanList({ items, welcomeBack = false }: { items: PlanItem[]; welcomeBack?: boolean }) {
  const shown = visiblePlan(items, welcomeBack);
  if (shown.length === 0) {
    return (
      <Section title="Plan">
        <EmptyState title="No plan yet" hint="Sync your games to get one." />
      </Section>
    );
  }

  const doneCount = shown.filter((item) => isItemDone(item)).length;
  const upNext = shown.findIndex((item) => !isItemDone(item));
  const first = shown.slice(0, FIRST_SHOWN);
  const rest = shown.slice(FIRST_SHOWN);

  return (
    <Section title="Plan" action={<span className="text-sm text-subtle">{doneCount} of {shown.length} done</span>}>
      {upNext === -1 && (
        <Notice tone="success">
          <span className="flex items-center gap-2">
            {CHECK}
            Plan complete. Nice work!
          </span>
        </Notice>
      )}
      <ul className="flex flex-col divide-y divide-line">
        {first.map((item, i) => (
          <li key={`${item.kind}-${i}`}>
            <PlanRow item={item} upNext={i === upNext} />
          </li>
        ))}
      </ul>
      {rest.length > 0 && (
        <Disclosure summary={`Show ${rest.length} more`}>
          <ul className="flex flex-col divide-y divide-line">
            {rest.map((item, j) => (
              <li key={`${item.kind}-${j + FIRST_SHOWN}`}>
                <PlanRow item={item} upNext={j + FIRST_SHOWN === upNext} />
              </li>
            ))}
          </ul>
        </Disclosure>
      )}
    </Section>
  );
}
