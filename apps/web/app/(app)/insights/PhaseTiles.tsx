import { Badge, Button } from '@/components/ui';
import { PHASE_KEYS, weakestPhase, type PhaseKey } from '@/lib/insights-deep';
import type { DeepInsights, PhaseStats } from '@/lib/types/deep';

const LABELS: Record<PhaseKey, string> = { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' };
// Where each phase is practised (spec 16 §3.2).
const PRACTISE: Record<PhaseKey, string> = { opening: '/openings', middlegame: '/puzzles', endgame: '/endgames' };

function fixed(value: number | null, suffix = ''): string {
  return value === null ? '—' : `${value.toFixed(1)}${suffix}`;
}

// One row per phase: accuracy, mistakes and blunders per game. The weakest phase gets a Focus badge.
export function PhaseTiles({ phases }: { phases: DeepInsights['phases'] }) {
  const weakest = weakestPhase(phases);
  return (
    <ul className="flex flex-col divide-y divide-line">
      {PHASE_KEYS.map((key) => (
        <PhaseTile key={key} label={LABELS[key]} href={PRACTISE[key]} stats={phases[key]} weakest={key === weakest} />
      ))}
    </ul>
  );
}

function PhaseTile({ label, href, stats, weakest }: { label: string; href: string; stats: PhaseStats; weakest: boolean }) {
  return (
    <li className="flex flex-col gap-3 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-ink">{label}</h3>
        {weakest && <Badge tone="danger">Focus</Badge>}
      </div>
      {stats.moves === 0 ? (
        <p className="text-subtle">Not enough moves yet</p>
      ) : (
        <dl className="grid grid-cols-3 gap-3 text-sm">
          <div>
            <dt className="text-subtle">Accuracy</dt>
            <dd className="font-semibold tabular-nums">{fixed(stats.accuracy, '%')}</dd>
          </div>
          <div>
            <dt className="text-subtle">Mistakes per game</dt>
            <dd className="font-semibold tabular-nums">{fixed(stats.mistakes)}</dd>
          </div>
          <div>
            <dt className="text-subtle">Big mistakes per game</dt>
            <dd className="font-semibold tabular-nums">{fixed(stats.blunders)}</dd>
          </div>
        </dl>
      )}
      <div>
        <Button variant="ghost" href={href}>
          Practice
        </Button>
      </div>
    </li>
  );
}
