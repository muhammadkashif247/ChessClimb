import Link from 'next/link';
import { ProgressRing } from '@/components/ProgressRing';
import { PlanCelebration } from '@/components/today/PlanCelebration';
import { clampCount, isItemDone, itemHref, visiblePlan } from '@/lib/progress';
import type { PlanItem } from '@/lib/types';

const EXTERNAL = /^https?:\/\//;
// The whole row is the link, so the tap target is at least 56px tall.
const ROW = 'flex min-h-14 items-start gap-3 py-3';

function PlanRow({ item, upNext }: { item: PlanItem; upNext: boolean }) {
  const done = isItemDone(item);
  const href = itemHref(item);
  const external = href !== undefined && EXTERNAL.test(href);
  const content = (
    <>
      <span
        aria-hidden="true"
        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-sm font-bold ${
          done ? 'animate-pop border-accent bg-accent text-accent-ink' : 'border-line'
        }`}
      >
        {done ? '✓' : ''}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className={href ? 'font-semibold group-hover:underline underline-offset-4' : 'font-semibold'}>
          {item.title}
          {external && <span className="sr-only"> (opens in a new tab)</span>}
        </p>
        {item.reason && <p className="text-sm text-subtle">{item.reason}</p>}
        <p className="text-sm text-subtle">
          {done ? 'Done' : `${clampCount(item.done, item.target)} of ${item.target}`}
        </p>
      </div>
      {upNext && (
        <span className="shrink-0 rounded-sm bg-accent-soft px-2 py-0.5 text-xs font-extrabold text-accent">
          Up next
        </span>
      )}
    </>
  );
  if (!href) return <li className={ROW}>{content}</li>;
  if (external) {
    return (
      <li>
        <a href={href} target="_blank" rel="noopener noreferrer" className={`group ${ROW}`}>
          {content}
        </a>
      </li>
    );
  }
  return (
    <li>
      <Link href={href} className={`group ${ROW}`}>
        {content}
      </Link>
    </li>
  );
}

// Gold ring for a finished plan. Drawn as a bordered badge because the shared ProgressRing is green.
function GoldRing() {
  return (
    <span
      aria-hidden="true"
      className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-[6px] border-gold text-lg font-extrabold text-ink"
    >
      ✓
    </span>
  );
}

export function PlanList({ items, welcomeBack = false }: { items: PlanItem[]; welcomeBack?: boolean }) {
  const shown = visiblePlan(items, welcomeBack);
  const doneCount = shown.filter((item) => isItemDone(item)).length;
  const upNext = shown.findIndex((item) => !isItemDone(item));
  const complete = shown.length > 0 && upNext === -1;
  const summary = `${doneCount} of ${shown.length} done`;

  return (
    <section aria-labelledby="plan-title" className="card flex flex-col gap-4">
      <header className="flex items-center gap-4">
        {shown.length > 0 &&
          (complete ? <GoldRing /> : <ProgressRing value={doneCount} max={shown.length} size={56} label={summary} />)}
        <div className="flex min-w-0 flex-col">
          <h2 id="plan-title" className="text-h2">
            Today’s plan
          </h2>
          {shown.length > 0 && (
            <p className="text-sm text-subtle">{complete ? 'Plan complete. Nice work!' : summary}</p>
          )}
        </div>
      </header>

      {shown.length === 0 ? (
        <p className="text-subtle">No plan yet. Sync your games to get one.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {shown.map((item, i) => (
            <PlanRow key={`${item.kind}-${i}`} item={item} upNext={i === upNext} />
          ))}
        </ul>
      )}
      {complete && <PlanCelebration />}
    </section>
  );
}
