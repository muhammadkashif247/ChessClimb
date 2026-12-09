import { Button, Section } from '@/components/ui';

// End screen for the "Fix your mistakes" session. XP: 10 per solve, 3 per miss (spec 11).
export function SessionEnd({ solved, total }: { solved: number; total: number }) {
  const xp = solved * 10 + (total - solved) * 3;
  return (
    <Section title="Session complete">
      <p className="flex items-center gap-2 text-lg text-accent">
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
        {`You solved ${solved} of ${total}.`}
      </p>
      <p className="text-subtle tabular-nums">{`+${xp} XP earned`}</p>
      <Button variant="primary" href="/today" className="w-fit">
        Back to Today
      </Button>
    </Section>
  );
}
