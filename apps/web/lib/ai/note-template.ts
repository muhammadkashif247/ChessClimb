// Template card for the coach's note, used with no key or on any failure. Numbers come only from the facts.
import { humanize } from '@/lib/labels';
import { ACTIONS } from './actions';
import { weaknessAdvice } from './advice';
import type { CoachNote, NoteFacts } from './note';

function trendSentence(trend: NoteFacts['trends'][number]): string {
  const name = humanize(trend.key);
  return trend.previous === null
    ? `${name} is now ${trend.recent}.`
    : `${name}: was ${trend.previous}, now ${trend.recent}.`;
}

export function coachNoteTemplate(facts: NoteFacts): CoachNote {
  if (!facts.weakness) {
    return {
      title: 'Your coach is ready',
      body: 'Solve a few puzzles and analyse some games. Your biggest leak will show up here.',
      action: { id: 'puzzles', label: ACTIONS.puzzles.label },
      source: 'template',
    };
  }
  const advice = weaknessAdvice(facts.weakness.key);
  const trend = facts.trends[0];
  return {
    title: `Your biggest leak: ${advice.label}`,
    body: trend ? `${advice.tip} ${trendSentence(trend)}` : advice.tip,
    action: { id: advice.action, label: ACTIONS[advice.action].label },
    source: 'template',
  };
}
