import { describe, expect, it } from 'vitest';
import { WEAKNESS_LABELS } from '@/lib/labels';
import type { WeaknessKey } from '@/lib/types';
import { isActionId } from './actions';
import { weaknessAdvice } from './advice';
import type { NoteFacts } from './note';
import { coachNoteTemplate } from './note-template';
import { allMovesAllowed } from './validate';

const BASE: NoteFacts = {
  weakness: { key: 'piece_safety', evidence: 'g1' },
  trends: [{ key: 'hung_pieces_per_game', recent: 2, previous: 3 }],
  rating: 512,
  target: 600,
  goals: [],
};

describe('coachNoteTemplate', () => {
  it('builds a complete card for the weakness, with the trend numbers from the facts', () => {
    const note = coachNoteTemplate(BASE);
    expect(note.source).toBe('template');
    expect(note.title).toBe('Your biggest leak: Piece safety');
    expect(note.body).toBe(
      'Before each move, check what your move leaves undefended. Pieces left unprotected per game: was 3, now 2.',
    );
    expect(note.action).toEqual({ id: 'mistakes', label: 'Fix your mistakes' });
  });

  it('uses "is now" when there is no previous value', () => {
    const note = coachNoteTemplate({ ...BASE, trends: [{ key: 'conversion_rate', recent: 0.5, previous: null }] });
    expect(note.body).toContain('Conversion rate is now 0.5.');
  });

  it('leaves the trend out when there is none', () => {
    const note = coachNoteTemplate({ ...BASE, trends: [] });
    expect(note.body).not.toMatch(/was|now/);
  });

  it('covers every weakness key with a label, a tip and a known action', () => {
    for (const key of Object.keys(WEAKNESS_LABELS) as WeaknessKey[]) {
      const note = coachNoteTemplate({ ...BASE, weakness: { key, evidence: 'g1' } });
      expect(note.title).toBe(`Your biggest leak: ${WEAKNESS_LABELS[key]}`);
      expect(note.body.length).toBeGreaterThan(10);
      expect(isActionId(note.action.id)).toBe(true);
    }
  });

  it('falls back for an unknown weakness key', () => {
    const note = coachNoteTemplate({ ...BASE, weakness: { key: 'new_thing', evidence: '' } });
    expect(note.title).toBe('Your biggest leak: New thing');
    expect(note.action.id).toBe('losses');
  });

  it('gives a welcome card when there is no weakness yet', () => {
    const note = coachNoteTemplate({ ...BASE, weakness: null, trends: [] });
    expect(note).toEqual({
      title: 'Your coach is ready',
      body: 'Solve a few puzzles and analyse some games. Your biggest leak will show up here.',
      action: { id: 'puzzles', label: 'Solve puzzles' },
      source: 'template',
    });
  });

  it('never contains a SAN-like move, so it always passes rule zero', () => {
    for (const key of Object.keys(WEAKNESS_LABELS)) {
      const note = coachNoteTemplate({ ...BASE, weakness: { key, evidence: '' } });
      expect(allMovesAllowed([note.title, note.body], [])).toBe(true);
    }
    expect(allMovesAllowed([coachNoteTemplate({ ...BASE, weakness: null }).body], [])).toBe(true);
  });

  it('weaknessAdvice returns the label for a known key', () => {
    expect(weaknessAdvice('time_use').label).toBe('Using your clock');
  });
});
