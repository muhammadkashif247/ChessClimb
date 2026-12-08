import { describe, expect, it } from 'vitest';
import { ACTIONS, actionRef, actionsInstruction, isActionId, parseActions } from './actions';

describe('ACTIONS', () => {
  it('maps the seven fixed ids to the spec 11 hrefs', () => {
    expect(Object.fromEntries(Object.entries(ACTIONS).map(([id, a]) => [id, a.href]))).toEqual({
      puzzles: '/puzzles',
      mistakes: '/train/mistakes',
      drill: '/drill',
      scenarios: '/scenarios',
      openings: '/openings',
      lessons: '/learn',
      losses: '/games?filter=losses',
    });
  });

  it('isActionId accepts only known ids', () => {
    expect(isActionId('drill')).toBe(true);
    expect(isActionId('toString')).toBe(false);
    expect(isActionId('admin')).toBe(false);
  });

  it('actionRef returns id, label and href', () => {
    expect(actionRef('losses')).toEqual({ id: 'losses', label: ACTIONS.losses.label, href: '/games?filter=losses' });
  });
});

describe('parseActions', () => {
  it('strips the ACTIONS line and keeps known ids in order', () => {
    const out = parseActions('Keep your pieces safe.\nACTIONS: drill,puzzles');
    expect(out.text).toBe('Keep your pieces safe.');
    expect(out.actions.map((a) => a.id)).toEqual(['drill', 'puzzles']);
    expect(out.actions[1].href).toBe('/puzzles');
  });

  it('drops unknown ids and keeps at most two', () => {
    const out = parseActions('Text\nACTIONS: nope, puzzles, drill, lessons, toString');
    expect(out.actions.map((a) => a.id)).toEqual(['puzzles', 'drill']);
  });

  it('removes repeated ids', () => {
    expect(parseActions('x\nACTIONS: drill,drill,drill').actions.map((a) => a.id)).toEqual(['drill']);
  });

  it('returns the text unchanged, with no actions, when there is no line', () => {
    expect(parseActions('Plain reply.')).toEqual({ text: 'Plain reply.', actions: [] });
  });

  it('gives no actions for an empty or unknown ACTIONS line but still strips it', () => {
    expect(parseActions('Hi\nACTIONS:')).toEqual({ text: 'Hi', actions: [] });
    expect(parseActions('Hi\nACTIONS: admin')).toEqual({ text: 'Hi', actions: [] });
  });

  it('uses the last ACTIONS line and strips every one', () => {
    const out = parseActions('A\nACTIONS: drill\nB\nACTIONS: losses');
    expect(out.text).toBe('A\nB');
    expect(out.actions.map((a) => a.id)).toEqual(['losses']);
  });
});

describe('actionsInstruction', () => {
  it('names every allowed id and the line format', () => {
    const text = actionsInstruction();
    expect(text).toContain('ACTIONS: id1,id2');
    for (const id of Object.keys(ACTIONS)) expect(text).toContain(`${id} (`);
  });
});
