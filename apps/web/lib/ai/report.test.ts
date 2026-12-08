import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Goal, Progress } from '@/lib/types';
import { reportFacts, weeklyReport, templateReport, type ReportFacts } from './report';
import { reportTemplate } from './report-template';
import { validReport } from './report-check';
import { saveSettings, getSettings } from './settings';

const KEY = 'gsk_secret_report_key_789';
const GROQ = 'https://api.groq.com/openai/v1';
const NOW = new Date('2026-12-08T10:00:00Z');

const PROGRESS: Progress = {
  analysed_games: 12,
  trends: {
    window: 10,
    metrics: [
      { key: 'hung_pieces_per_game', recent: 2, previous: 3, better: 'lower' },
      { key: 'conversion_rate', recent: 40, previous: 35, better: 'higher' },
    ],
  },
  streak: { weeks: 3, days_this_week: 4, target_days: 5, active_today: false },
  xp: { total: 420, level: 3, level_xp: 20, next_level_xp: 500 },
  since_start: { puzzles_solved: 30, lessons_done: 2, scenarios_passed: 1, games_analysed: 12 },
  mistakes_due: 6,
  last_active_at: null,
};

const GOALS: Goal[] = [{ id: 'g1', kind: 'puzzles', title: 'Solve 10 puzzles', progress: 4, target: 10, status: 'active' }];

const FACTS: ReportFacts = reportFacts({
  progress: PROGRESS,
  ladder: { rating: 512, target: 600 },
  weaknesses: [{ key: 'piece_safety', evidence: 'g1' }],
  goals: GOALS,
  now: NOW,
});

const GOOD = {
  went_well: 'You were active on 4 of 5 days, and hung pieces fell from 3 to 2.',
  work_on: 'Check what each move leaves undefended.',
  plan: 'Clear the 6 mistakes first in Mistakes. Then solve a few Puzzles.',
  action_id: 'mistakes',
};

function reply(status: number, text: string) {
  return { status, ok: status >= 200 && status < 300, text: async () => text };
}

function completion(content: unknown): ReturnType<typeof reply> {
  const text = typeof content === 'string' ? content : JSON.stringify(content);
  return reply(200, JSON.stringify({ choices: [{ message: { content: text } }] }));
}

let fetchMock: ReturnType<typeof vi.fn>;

function reportKeys(): string[] {
  return Object.keys(window.localStorage).filter((k) => k.startsWith('ccai:cache:'));
}

beforeEach(() => {
  window.localStorage.clear();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  saveSettings({ provider: 'groq', key: KEY, model: 'openai/gpt-oss-20b' });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('reportFacts', () => {
  it('takes the week start, all trend metrics, the top 3 weaknesses and the goals', () => {
    const many = reportFacts({
      progress: PROGRESS,
      ladder: null,
      weaknesses: [
        { key: 'a', evidence: 'e1' },
        { key: 'b', evidence: 'e2' },
        { key: 'c', evidence: 'e3' },
        { key: 'd', evidence: 'e4' },
      ],
      goals: GOALS,
      now: NOW,
    });
    expect(many.week_start).toBe('2026-12-07');
    expect(many.trends).toHaveLength(2);
    expect(many.weaknesses.map((w) => w.key)).toEqual(['a', 'b', 'c']);
    expect(many.goals).toEqual([{ title: 'Solve 10 puzzles', progress: 4, target: 10, status: 'active' }]);
    expect(many.rating).toBeNull();
    expect(many.target).toBeNull();
  });
});

describe('weeklyReport without a key', () => {
  it('returns the template and makes no request', async () => {
    window.localStorage.removeItem('ccai:settings');
    const report = await weeklyReport(FACTS);
    expect(report.source).toBe('template');
    expect(report.action.href).toBe('/train/mistakes');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(reportKeys()).toEqual([]);
  });
});

describe('weeklyReport with a key', () => {
  it('returns the AI card with the action from the fixed map, and caches it under ccai:cache:', async () => {
    fetchMock.mockResolvedValue(completion(GOOD));
    const report = await weeklyReport(FACTS);
    expect(report).toEqual({
      went_well: GOOD.went_well,
      work_on: GOOD.work_on,
      plan: GOOD.plan,
      action: { id: 'mistakes', label: 'Fix your mistakes', href: '/train/mistakes' },
      source: 'ai',
    });
    expect(reportKeys()).toHaveLength(1);
  });

  it('uses the cache on the next call in the same week without a request', async () => {
    fetchMock.mockResolvedValue(completion(GOOD));
    await weeklyReport(FACTS);
    const again = await weeklyReport(FACTS);
    expect(again.source).toBe('ai');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reuses the week answer when only xp and puzzle counts change', async () => {
    fetchMock.mockResolvedValue(completion(GOOD));
    await weeklyReport(FACTS);
    const moved = reportFacts({
      progress: {
        ...PROGRESS,
        xp: { ...PROGRESS.xp, total: 900 },
        since_start: { ...PROGRESS.since_start, puzzles_solved: 55 },
      },
      ladder: { rating: 512, target: 600 },
      weaknesses: [{ key: 'piece_safety', evidence: 'g1' }],
      goals: GOALS,
      now: NOW,
    });
    const again = await weeklyReport(moved);
    expect(again.source).toBe('ai');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('asks again in a new week, because the facts carry the week start', async () => {
    fetchMock.mockResolvedValue(completion(GOOD));
    await weeklyReport(FACTS);
    const nextWeek = reportFacts({
      progress: PROGRESS,
      ladder: { rating: 512, target: 600 },
      weaknesses: [{ key: 'piece_safety', evidence: 'g1' }],
      goals: GOALS,
      now: new Date('2026-12-15T10:00:00Z'),
    });
    await weeklyReport(nextWeek);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('sends the facts to the provider origin only', async () => {
    fetchMock.mockResolvedValue(completion(GOOD));
    await weeklyReport(FACTS);
    const [url] = fetchMock.mock.calls[0];
    expect(String(url)).toBe(`${GROQ}/chat/completions`);
    expect(String(url).startsWith('https://api.groq.com/')).toBe(true);
    const body = String(fetchMock.mock.calls[0][1].body);
    expect(body).toContain('weekly_report');
    expect(body).not.toContain(KEY);
  });

  it.each([
    ['a SAN move in work_on', { ...GOOD, work_on: 'Play Nf3 to stop it.' }],
    ['a number not in the facts', { ...GOOD, plan: 'Solve 50 puzzles in Puzzles.' }],
    ['an unknown action id', { ...GOOD, action_id: 'admin' }],
    ['an empty went_well', { ...GOOD, went_well: '   ' }],
    ['a went_well over 200 characters', { ...GOOD, went_well: 'x'.repeat(201) }],
    ['a plan over 300 characters', { ...GOOD, plan: 'Read on. '.repeat(40) }],
    ['a missing field', { went_well: 'Only this', action_id: 'drill' }],
    ['text that is not JSON', 'Sorry, I cannot help with that.'],
  ])('falls back to the template for %s', async (_, content) => {
    fetchMock.mockResolvedValue(completion(content));
    const report = await weeklyReport(FACTS);
    expect(report.source).toBe('template');
    expect(reportKeys()).toEqual([]);
  });

  it('falls back to the template on a provider error, and on a network error', async () => {
    fetchMock.mockResolvedValue(reply(500, 'boom'));
    expect((await weeklyReport(FACTS)).source).toBe('template');
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    expect((await weeklyReport(FACTS)).source).toBe('template');
  });
});

describe('template', () => {
  it('passes its own validator, so it never needs a fallback of its own', () => {
    expect(validReport(reportTemplate(FACTS), FACTS)).toBe(true);
  });

  it('names the streak, the improved trend, the leak and the due mistakes', () => {
    const card = templateReport(FACTS);
    expect(card.went_well).toContain('4 of 5 days');
    expect(card.work_on).toContain('Piece safety');
    expect(card.plan).toContain('6 mistakes');
    expect(card.source).toBe('template');
  });

  it('with no weakness and no due mistakes, points to puzzles', () => {
    const quiet = reportFacts({
      progress: {
        ...PROGRESS,
        mistakes_due: 0,
        streak: { ...PROGRESS.streak, days_this_week: 0 },
        trends: { window: 10, metrics: [] },
      },
      ladder: null,
      weaknesses: [],
      goals: [],
      now: NOW,
    });
    expect(templateReport(quiet).action.id).toBe('puzzles');
    expect(templateReport(quiet).went_well).toContain('level 3');
  });
});
