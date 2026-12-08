'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getSettings } from '@/lib/ai/settings';
import { templateReport, weeklyReport, type ReportFacts, type WeeklyReport } from '@/lib/ai/report';

// "Your week" card. Shows the template at once. With a stored key, swaps in the AI report when it is ready.
export function WeeklyReportCard({ facts }: { facts: ReportFacts }) {
  const [report, setReport] = useState<WeeklyReport>(() => templateReport(facts));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const settings = getSettings();
    if (!settings) return;
    let live = true;
    setBusy(true);
    void weeklyReport(facts)
      .then((next) => {
        if (live) setReport(next);
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [facts]);

  return (
    <section aria-labelledby="week-title" aria-busy={busy} className="card flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-surface-3 px-3 py-1 text-sm font-extrabold text-streak-ink">
          {facts.streak.days_this_week} of {facts.streak.target_days} days
        </span>
        <span className="rounded-full bg-xp-soft px-3 py-1 text-sm font-extrabold text-xp">Level {facts.xp.level}</span>
      </div>
      <h2 id="week-title" className="text-h2">
        Your week
      </h2>

      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-extrabold uppercase text-faint">Went well</h3>
        <p>{report.went_well}</p>
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-extrabold uppercase text-faint">Work on</h3>
        <p>{report.work_on}</p>
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-extrabold uppercase text-faint">Plan</h3>
        <p>{report.plan}</p>
      </div>

      {busy && (
        <p role="status" className="text-sm text-faint">
          Writing your report...
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={report.action.href} className="btn btn-primary w-fit">
          {report.action.label}
        </Link>
        <p className="text-sm text-faint">{report.source === 'ai' ? 'Written by your AI' : 'Built from your stats'}</p>
      </div>
    </section>
  );
}
