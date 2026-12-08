// Template for the weekly report, used with no key or on any failure. Every number comes from the facts.
import { humanize } from '@/lib/labels';
import type { ActionId } from './actions';
import { weaknessAdvice } from './advice';
import type { ReportFacts, ReportText } from './report-facts';

type Trend = ReportFacts['trends'][number];

const improved = (t: Trend): boolean =>
  t.previous !== null && (t.better === 'lower' ? t.recent < t.previous : t.recent > t.previous);

function wentWell(facts: ReportFacts): string {
  const parts: string[] = [];
  const { days_this_week: days, target_days: target } = facts.streak;
  if (days > 0) parts.push(`You were active on ${days} of ${target} days this week.`);
  const up = facts.trends.find(improved);
  if (up) parts.push(`${humanize(up.key)} got better, from ${up.previous} to ${up.recent}.`);
  if (parts.length === 0) parts.push(`You are on level ${facts.xp.level}. Every session adds up.`);
  return parts.join(' ');
}

function workOn(facts: ReportFacts): string {
  const top = facts.weaknesses[0];
  if (top) {
    const advice = weaknessAdvice(top.key);
    return `Your biggest leak is ${advice.label}. ${advice.tip}`;
  }
  if (facts.mistakes_due > 0) return `${facts.mistakes_due} mistakes are due for review.`;
  return 'Keep playing and analysing games. Your next leak will show up here.';
}

function plan(facts: ReportFacts): string {
  const steps: string[] = [];
  if (facts.mistakes_due > 0) steps.push(`Clear the ${facts.mistakes_due} mistakes due in Mistakes.`);
  steps.push('Solve a few puzzles in Puzzles.');
  const goal = facts.goals.find((g) => g.status === 'active');
  steps.push(goal ? `Push "${goal.title}" forward on Today.` : 'Read one lesson in Lessons.');
  return steps.join(' ');
}

function actionFor(facts: ReportFacts): ActionId {
  const top = facts.weaknesses[0];
  if (top) return weaknessAdvice(top.key).action;
  return facts.mistakes_due > 0 ? 'mistakes' : 'puzzles';
}

export function reportTemplate(facts: ReportFacts): ReportText {
  return {
    went_well: wentWell(facts),
    work_on: workOn(facts),
    plan: plan(facts),
    action_id: actionFor(facts),
  };
}
