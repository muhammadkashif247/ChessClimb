import Link from 'next/link';
import { OpeningDrill } from '@/components/OpeningDrill';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { loadOrNull } from '@/lib/load';
import { formatLine, moveNumber } from '@/lib/training-labels';
import type { DeviationsResponse, RepertoireResponse } from '@/lib/types';

const SECTIONS: { key: 'white' | 'black_vs_e4' | 'black_vs_d4' | 'black_vs_other'; title: string }[] = [
  { key: 'white', title: 'As White' },
  { key: 'black_vs_e4', title: 'As Black after 1. e4' },
  { key: 'black_vs_d4', title: 'As Black after 1. d4' },
  { key: 'black_vs_other', title: 'As Black after other first moves' },
];

export default async function Page() {
  const [repertoire, deviations] = await Promise.all([
    loadOrNull(api<RepertoireResponse>('/openings/repertoire')),
    loadOrNull(api<DeviationsResponse>('/openings/deviations')),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Openings</h1>
        {repertoire && <p className="text-subtle">Your repertoire for the {repertoire.band} band.</p>}
      </header>

      {repertoire ? (
        <>
          <OpeningDrill />
          {SECTIONS.map((section) => (
            <section key={section.key} aria-labelledby={`rep-${section.key}`} className="flex flex-col gap-3">
              <h2 id={`rep-${section.key}`} className="text-lg font-semibold">
                {section.title}
              </h2>
              {repertoire[section.key].length === 0 ? (
                <p className="text-subtle">No lines here yet.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {repertoire[section.key].map((line, i) => (
                    <li key={i} className="card tabular-nums">
                      {formatLine(line)}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </>
      ) : (
        <p className="card text-subtle">Your repertoire appears once your games are synced.</p>
      )}

      <section aria-labelledby="dev-title" className="flex flex-col gap-3">
        <h2 id="dev-title" className="text-lg font-semibold">
          Where your games left the repertoire
        </h2>
        {!deviations || deviations.items.length === 0 ? (
          <p className="text-subtle">No deviations found in your recent games.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {deviations.items.map((d) => (
              <li key={`${d.game_id}-${d.ply}`} className="card flex flex-col gap-2">
                <p className="font-semibold">
                  Move {moveNumber(d.ply)}: you played {d.played_san}
                </p>
                <p className="text-sm text-subtle">
                  Expected {d.expected_san.join(' or ')} · as {d.color} · {formatDate(d.end_time)}
                </p>
                <Link href={`/review/${d.game_id}`} className="w-fit font-semibold text-accent underline underline-offset-4">
                  Review this game
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
