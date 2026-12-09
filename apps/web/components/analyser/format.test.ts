import { describe, expect, it } from 'vitest';
import { analysisText, downloadText, formatEta, formatSpeed, liveLine, pillLabel } from './format';

describe('formatEta', () => {
  it('rounds to minutes', () => {
    expect(formatEta(360)).toBe('about 6 min');
    expect(formatEta(89)).toBe('about 1 min');
  });

  it('says under a minute below 60 seconds', () => {
    expect(formatEta(0)).toBe('under a minute');
    expect(formatEta(59)).toBe('under a minute');
  });

  it('returns null without an estimate', () => {
    expect(formatEta(null)).toBeNull();
    expect(formatEta(undefined)).toBeNull();
    expect(formatEta(Number.NaN)).toBeNull();
  });
});

describe('formatSpeed', () => {
  it('rounds positions per second', () => {
    expect(formatSpeed(4.6)).toBe('5 positions/s');
  });

  it('returns null without a reading', () => {
    expect(formatSpeed(null)).toBeNull();
  });
});

describe('pillLabel', () => {
  const idle = { running: false, state: null };

  it('shows the download while sync runs', () => {
    const state = { status: 'syncing' as const, months_done: 12, months_total: 24, games_total: 300 };
    expect(pillLabel({ running: true, state }, {})).toBe('Downloading 12/24 months');
  });

  it('shows analysis progress while the drain runs', () => {
    const analysis = { deepDone: 37, deepTotal: 100, deepRemaining: 63, running: true, paused: null };
    expect(pillLabel(idle, analysis)).toBe('Analysing 37/100');
  });

  it('shows Paused whenever the analysis is paused, by the user or by the page', () => {
    const analysis = { deepDone: 37, deepTotal: 100, deepRemaining: 63, running: false };
    expect(pillLabel(idle, { ...analysis, paused: 'user' })).toBe('Paused 37/100');
    expect(pillLabel(idle, { ...analysis, paused: 'hidden' })).toBe('Paused 37/100');
  });

  it('is hidden when idle, even with games left that cannot be processed', () => {
    expect(pillLabel(idle, { deepDone: 37, deepTotal: 100, deepRemaining: 63, running: false, paused: null })).toBeNull();
  });

  it('is hidden when nothing is left to analyse, even if paused', () => {
    const done = { deepDone: 100, deepTotal: 100, deepRemaining: 0, running: false };
    expect(pillLabel(idle, { ...done, paused: 'user' })).toBeNull();
    expect(pillLabel(idle, { ...done, paused: null })).toBeNull();
  });

  it('is hidden before the first read', () => {
    expect(pillLabel(idle, { deepDone: 0, deepTotal: null, deepRemaining: 0, running: true, paused: null })).toBeNull();
  });
});

describe('analysisText and liveLine', () => {
  it('describes a finished and an active analysis', () => {
    expect(analysisText({ deepDone: 100, deepTotal: 100, deepRemaining: 0 })).toBe('All 100 games analysed.');
    expect(analysisText({ deepDone: 37, deepTotal: 100, deepRemaining: 63 })).toBe('37 of 100 games analysed.');
  });

  it('joins speed and time left', () => {
    expect(liveLine({ positionsPerSecond: 4, etaSeconds: 360 })).toBe('4 positions/s · Time left: about 6 min');
    expect(liveLine({ positionsPerSecond: null, etaSeconds: null })).toBeNull();
  });
});

describe('downloadText', () => {
  it('says how many games are downloaded, without months, once done', () => {
    expect(downloadText({ status: 'done', months_done: 24, months_total: 24, games_total: 1204 })).toBe('1204 games downloaded.');
  });

  it('shows the month x of y while syncing', () => {
    expect(downloadText({ status: 'syncing', months_done: 3, months_total: 24, games_total: 310 })).toBe(
      '310 games downloaded so far, month 3 of 24.',
    );
  });

  it('says it has not started or is still finding games', () => {
    expect(downloadText(null)).toBe('Your download has not started yet.');
    expect(downloadText({ status: 'syncing', months_done: 0, months_total: 0, games_total: 0 })).toBe('Finding your games…');
  });
});
