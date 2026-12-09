// Coach chips: four suggested questions built from /coach/context, and a factual template answer for each
// when there is no key. Numbers in the answers come only from the context.
import type { CoachContext } from '@/lib/types';
import { actionRef, type ActionRef } from './actions';
import { weaknessAdvice } from './advice';

export type ChipId = 'weakness' | 'loss' | 'rung' | 'goal';
export type Chip = { id: ChipId; question: string };
export type ChipAnswer = { text: string; actions: ActionRef[] };

export function suggestChips(ctx: CoachContext): Chip[] {
  const top = ctx.weakness_top[0];
  const loss = ctx.recent_games.find((g) => g.result === 'loss');
  const goal = ctx.goals.find((g) => g.status === 'active');
  return [
    {
      id: 'weakness',
      question: top ? `How do I get better at ${weaknessAdvice(top.key).label.toLowerCase()}?` : 'Where should I focus first?',
    },
    {
      id: 'loss',
      question: loss?.opening
        ? `What went wrong in my recent loss (${loss.opening})?`
        : 'What went wrong in my recent losses?',
    },
    {
      id: 'rung',
      question: ctx.target !== null ? `What do I need to reach ${ctx.target}?` : 'How do I reach my next target?',
    },
    {
      id: 'goal',
      question: goal ? `How do I reach my goal "${goal.title}"?` : 'What goal should I set next?',
    },
  ];
}

export function templateAnswer(id: ChipId, ctx: CoachContext): ChipAnswer {
  switch (id) {
    case 'weakness': {
      const top = ctx.weakness_top[0];
      if (!top) return { text: 'No weak spot is clear yet. Solve a few puzzles and analyse some games.', actions: [] };
      const advice = weaknessAdvice(top.key);
      return { text: `Your biggest leak is ${advice.label} (score ${top.score}). ${advice.tip}`, actions: [actionRef(advice.action)] };
    }
    case 'loss': {
      const games = ctx.recent_games;
      if (games.length === 0) return { text: 'No recent games yet. Sync your games to see them here.', actions: [] };
      const losses = games.filter((g) => g.result === 'loss').length;
      return {
        text: `${losses} of your last ${games.length} games were losses. Review them to find the move where each one turned.`,
        actions: [actionRef('losses')],
      };
    }
    case 'rung': {
      const rating = `Your rating is ${ctx.rating ?? 'not known yet'}.`;
      if (ctx.target === null) return { text: `${rating} Solve puzzles to climb.`, actions: [actionRef('puzzles')] };
      const gap = ctx.rating === null ? '' : `, ${ctx.target - ctx.rating} points to go`;
      return { text: `${rating} Your next target is ${ctx.target}${gap}.`, actions: [actionRef('puzzles')] };
    }
    case 'goal': {
      const goal = ctx.goals.find((g) => g.status === 'active');
      if (!goal) return { text: 'You have no active goal yet.', actions: [] };
      return { text: `Your goal "${goal.title}" is at ${goal.progress} of ${goal.target}.`, actions: [actionRef('puzzles')] };
    }
  }
}
