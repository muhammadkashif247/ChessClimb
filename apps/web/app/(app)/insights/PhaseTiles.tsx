import Link from 'next/link';
import { PHASE_KEYS, weakestPhase, type PhaseKey } from '@/lib/insights-deep';
import type { DeepInsights, PhaseStats } from '@/lib/types/deep';

const LABELS: Record<PhaseKey, string> = { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' };
// Where each phase is practised (spec 16 §3.2).
const PRACTISE: Record<PhaseKey, string> = { opening: '/openings', middlegame: '/puzzles', endgame: '/endgames' };

function fixed(value: number | null, suffix = ''): string {
  return value === null ? '—' : `${value.toFixed(1)}${suffix}`;
}

// One tile per phase: accuracy, mistakes and blunders per game. The weakest phase gets a text tag.
export function PhaseTiles({ phases }: { phases: DeepInsights['phases'] }) {
  const weakest = weakestPhase(phases);
  return (
    <ul className="grid gap-4 md:grid-cols-3">
      {PHASE_KEYS.map((key) => (
        <PhaseTile key={key} label={LABELS[key]} href={PRACTISE[key]} stats={phases[key]} weakest={key === weakest} />
      ))}
    </ul>
  );
}

function PhaseTile({ label, href, stats, weakest }: { label: string; href: string; stats: PhaseStats; weakest: boolean }) {
  return (
    <li className="card flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{label}</h3>
        {weakest && (
          <span className="rounded-full bg-danger-soft px-2.5 py-0.5 text-sm font-semibold text-danger-edge">Work on this</span>
        )}
      </div>
      {stats.moves === 0 ? (
        <p className="text-subtle">Not enough moves yet</p>
      ) : (
        <dl className="flex flex-col gap-2">
          <div>
            <dt className="text-sm text-subtle">Accuracy</dt>
            <dd className="font-semibold tabular-nums">{fixed(stats.accuracy, '%')}</dd>
          </div>
          <div>
            <dt className="text-sm text-subtle">Mistakes per game</dt>
            <dd className="font-semibold tabular-nums">{fixed(stats.mistakes)}</dd>
          </div>
          <div>
            <dt className="text-sm text-subtle">Blunders per game</dt>
            <dd className="font-semibold tabular-nums">{fixed(stats.blunders)}</dd>
          </div>
        </dl>
      )}
      <Link href={href} className="w-fit font-semibold text-accent underline underline-offset-4">
        Practise
      </Link>
    </li>
  );
}
