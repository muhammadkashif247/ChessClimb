// Validation of a model's weekly report. A failing reply is replaced by the template (spec 03, spec 12).
import { isActionId } from './actions';
import type { ReportFacts, ReportText } from './report-facts';
import { allMovesAllowed, numbersFromFacts } from './validate';

export const REPORT_LIMITS = { went_well: 200, work_on: 200, plan: 300 } as const;

/**
 * Checks that apply to a stored answer too: a known action id, non-empty texts within their caps, no SAN move.
 * (The report names no move, so no move is allowed.)
 */
export function validCachedReport(value: ReportText): boolean {
  if (!isActionId(value.action_id)) return false;
  const fields = [value.went_well, value.work_on, value.plan];
  const within = (Object.keys(REPORT_LIMITS) as (keyof typeof REPORT_LIMITS)[]).every(
    (f) => value[f].trim() !== '' && value[f].length <= REPORT_LIMITS[f],
  );
  return within && allMovesAllowed(fields, []);
}

/** A fresh reply: the cached checks, plus every number must appear in the facts. */
export function validReport(value: ReportText, facts: ReportFacts): boolean {
  if (!validCachedReport(value)) return false;
  return numbersFromFacts([value.went_well, value.work_on, value.plan], facts);
}
