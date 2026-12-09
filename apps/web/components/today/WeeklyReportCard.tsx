'use client';

import { useEffect, useState } from 'react';
import { Badge, Button, Section } from '@/components/ui';
import { getSettings } from '@/lib/ai/settings';
import { templateReport, weeklyReport, type ReportFacts, type WeeklyReport } from '@/lib/ai/report';

// "Your week" section. Shows the template at once. With a stored key, swaps in the AI report when it is ready.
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
    <Section title="Your week">
      <div className="flex flex-wrap gap-2">
        <Badge tone="warn">
          {facts.streak.days_this_week} of {facts.streak.target_days} days
        </Badge>
        <Badge>Level {facts.xp.level}</Badge>
      </div>

      <div className="flex flex-col gap-1">
        <h3 className="font-semibold text-ink">Went well</h3>
        <p>{report.went_well}</p>
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="font-semibold text-ink">Focus</h3>
        <p>{report.work_on}</p>
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="font-semibold text-ink">Plan</h3>
        <p>{report.plan}</p>
      </div>

      {busy && (
        <p role="status" className="text-sm text-faint">
          Writing your report…
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button href={report.action.href}>{report.action.label}</Button>
        <p className="text-sm text-faint">{report.source === 'ai' ? 'Written by your AI' : 'Built from your stats'}</p>
      </div>
    </Section>
  );
}
