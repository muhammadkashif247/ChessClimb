// Weekly report card ("Your week", spec 12 section 4). Browser only. With a key: one provider call, validated,
// cached (ccai:cache:, keyed on the facts, which include the week start). Without a key, or on failure: the template.
import { ACTIONS, actionRef, type ActionRef } from './actions';
import { grounded } from './grounded';
import { validCachedReport, validReport } from './report-check';
import type { ReportFacts, ReportText } from './report-facts';
import { reportTemplate } from './report-template';

export { reportFacts, type ReportFacts, type ReportInput } from './report-facts';

export type WeeklyReport = {
  went_well: string;
  work_on: string;
  plan: string;
  action: ActionRef;
  source: 'ai' | 'template';
};

const MAX_TOKENS = 400;

function reportSystem(): string {
  return (
    'You write a short, friendly weekly report for a chess player. Frame it as this week and progress so far. ' +
    'Never write about losses or a streak at risk. Use ONLY the facts given. Never name a chess move. ' +
    'Use only numbers that appear in the facts. Reply as JSON with: ' +
    'went_well (at most 200 characters: what went well), ' +
    'work_on (at most 200 characters: the main thing to improve), ' +
    'plan (at most 300 characters: two or three short steps that name app sections such as Mistakes, Puzzles or Lessons), ' +
    `and action_id, one of: ${Object.keys(ACTIONS).join(', ')}. Use short, simple words.`
  );
}

const reportSchema = {
  type: 'object',
  properties: {
    went_well: { type: 'string' },
    work_on: { type: 'string' },
    plan: { type: 'string' },
    action_id: { type: 'string', enum: Object.keys(ACTIONS) },
  },
  required: ['went_well', 'work_on', 'plan', 'action_id'],
  additionalProperties: false,
};

function toCard(text: ReportText, source: WeeklyReport['source']): WeeklyReport {
  return {
    went_well: text.went_well,
    work_on: text.work_on,
    plan: text.plan,
    action: actionRef(text.action_id),
    source,
  };
}

/** The template card, synchronously: shown at once before any AI reply. */
export function templateReport(facts: ReportFacts): WeeklyReport {
  return toCard(reportTemplate(facts), 'template');
}

export async function weeklyReport(facts: ReportFacts): Promise<WeeklyReport> {
  const result = await grounded<ReportText>({
    kind: 'weekly_report',
    facts,
    // One report per week: a change in xp or puzzle counts alone does not ask the provider again.
    cacheFacts: {
      week_start: facts.week_start,
      rating: facts.rating,
      target: facts.target,
      weakness: facts.weaknesses[0]?.key ?? null,
    },
    system: reportSystem(),
    schemaName: 'weekly_report',
    schema: reportSchema,
    maxTokens: MAX_TOKENS,
    fields: ['went_well', 'work_on', 'plan', 'action_id'],
    valid: (value) => validReport(value, facts),
    validCached: validCachedReport,
    template: () => reportTemplate(facts),
  });
  return toCard(result.value, result.source);
}
