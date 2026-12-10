import type { Manifest } from '../manifest/types';

// Placeholder geometry for the Preview composition only. Not used by Launch; real boxes come from public/capture/manifest.json.
const reviewBoxes = {
  board: { x: 120, y: 140, w: 720, h: 720 },
  evalBar: { x: 856, y: 140, w: 24, h: 720 },
  moveList: { x: 1153, y: 702, w: 325, h: 1292 },
  coachLine: { x: 1000, y: 700, w: 800, h: 120 },
  glyphBlunder: { x: 882, y: 387, w: 23, h: 23 },
  'glyph:6': { x: 1444, y: 772, w: 23, h: 23 },
  'glyph:7': { x: 1302, y: 820, w: 23, h: 23 },
  'glyph:8': { x: 1444, y: 820, w: 23, h: 23 },
  nextButton: { x: 1000, y: 900, w: 160, h: 56 },
  bestButton: { x: 1200, y: 900, w: 160, h: 56 },
};

const listBoxes = {
  list: { x: 1000, y: 180, w: 500, h: 800 },
  firstLesson: { x: 1040, y: 260, w: 420, h: 90 },
};

export const fixtureManifest: Manifest = {
  viewport: { width: 1920, height: 1080, scale: 2 },
  // Placeholder: the real habit comes from the capture's facts field.
  facts: { habit: { key: 'habitRow2', name: 'Hanging piece', games: 45, of: 100 } },
  stills: {
    'review-step-dark': { file: 'stills/review-step-dark.png', boxes: reviewBoxes },
    'review-step-light': { file: 'stills/review-step-light.png', boxes: reviewBoxes },
    'today-dark': {
      file: 'stills/today-dark.png',
      boxes: {
        plan: { x: 560, y: 260, w: 800, h: 520 },
        startButton: { x: 1040, y: 820, w: 200, h: 60 },
        heading: { x: 560, y: 150, w: 600, h: 60 },
      },
    },
    'today-light': { file: 'stills/today-light.png', boxes: {} },
    'progress-dark': {
      file: 'stills/progress-dark.png',
      boxes: {
        chart: { x: 160, y: 180, w: 1000, h: 520 },
        habits: { x: 1240, y: 180, w: 520, h: 520 },
        habitRow0: { x: 1260, y: 260, w: 480, h: 70 },
        habitRow1: { x: 1260, y: 350, w: 480, h: 70 },
        habitRow2: { x: 1260, y: 440, w: 480, h: 70 },
        weakness: { x: 1260, y: 560, w: 480, h: 110 },
      },
    },
    'progress-light': { file: 'stills/progress-light.png', boxes: {} },
    'games-dark': { file: 'stills/games-dark.png', boxes: { list: { x: 300, y: 180, w: 1300, h: 800 } } },
    'lessons-dark': { file: 'stills/lessons-dark.png', boxes: listBoxes },
    'lessons-light': { file: 'stills/lessons-light.png', boxes: listBoxes },
    'lesson-dark': {
      file: 'stills/lesson-dark.png',
      boxes: {
        title: { x: 400, y: 160, w: 1100, h: 90 },
        body: { x: 400, y: 300, w: 1100, h: 500 },
      },
    },
  },
  clips: {
    'review-step': {
      file: 'clips/review-step.webm',
      durationMs: 13233,
      startTrimMs: 1374,
      events: [
        { tMs: 4000, type: 'click', x: 1080, y: 928, label: 'Next' },
        { tMs: 7000, type: 'click', x: 1280, y: 928, label: 'Best' },
      ],
      boxes: reviewBoxes,
    },
    puzzle: {
      file: 'clips/puzzle.webm',
      durationMs: 5800,
      startTrimMs: 45,
      events: [
        { tMs: 2744, type: 'drag', x: 965, y: 593, label: 'd6-b4' },
        { tMs: 4043, type: 'appear', x: 0, y: 0, label: 'Solved!' },
      ],
      boxes: {
        board: { x: 560, y: 140, w: 640, h: 640 },
        status: { x: 1280, y: 300, w: 500, h: 120 },
      },
    },
    assistant: {
      file: 'clips/assistant.webm',
      durationMs: 9367,
      startTrimMs: 1275,
      events: [
        { tMs: 3002, type: 'click', x: 1300, y: 895 },
        { tMs: 6842, type: 'click', x: 1180, y: 500 },
      ],
      boxes: {
        panel: { x: 1040, y: 120, w: 800, h: 840 },
        input: { x: 1080, y: 860, w: 600, h: 70 },
        reply: { x: 1553, y: 153, w: 316, h: 198 },
        moveLink: { x: 1745, y: 190, w: 57, h: 26 },
      },
    },
    analysis: {
      file: 'clips/analysis.webm',
      durationMs: 36233,
      events: [
        { tMs: 1500, type: 'click', x: 960, y: 200, label: 'Analysis pill' },
        { tMs: 33934, type: 'appear', x: 0, y: 0, label: 'All 100 games analysed.' },
      ],
      boxes: {
        pill: { x: 700, y: 120, w: 520, h: 60 },
        panel: { x: 600, y: 200, w: 720, h: 640 },
        counter: { x: 760, y: 300, w: 400, h: 90 },
      },
    },
    games: {
      file: 'clips/games.webm',
      durationMs: 9000,
      startTrimMs: 0,
      events: [{ tMs: 2000, type: 'click', x: 900, y: 400, label: 'Row' }],
      boxes: {
        list: { x: 300, y: 180, w: 1300, h: 800 },
        firstRow: { x: 320, y: 240, w: 1260, h: 72, tMs: 2000 },
        newBadge: { x: 1480, y: 250, w: 60, h: 24, tMs: 3200 },
      },
    },
    openings: {
      file: 'clips/openings.webm',
      durationMs: 7000,
      startTrimMs: 0,
      events: [{ tMs: 2000, type: 'click', x: 700, y: 400 }],
      boxes: { table: { x: 300, y: 200, w: 800, h: 700 }, line: { x: 1150, y: 200, w: 500, h: 500 } },
    },
    endgames: {
      file: 'clips/endgames.webm',
      durationMs: 7000,
      startTrimMs: 0,
      events: [{ tMs: 3000, type: 'drag', x: 700, y: 600 }],
      boxes: { board: { x: 560, y: 140, w: 640, h: 640 } },
    },
    rush: {
      file: 'clips/rush.webm',
      durationMs: 7000,
      startTrimMs: 0,
      events: [{ tMs: 3000, type: 'drag', x: 700, y: 600 }],
      boxes: { clock: { x: 1300, y: 200, w: 300, h: 100 }, board: { x: 560, y: 140, w: 640, h: 640 } },
    },
    play: {
      file: 'clips/play.webm',
      durationMs: 7000,
      startTrimMs: 0,
      events: [{ tMs: 3000, type: 'click', x: 900, y: 500 }],
      boxes: { board: { x: 560, y: 140, w: 640, h: 640 }, setup: { x: 1300, y: 200, w: 500, h: 400 } },
    },
  },
};
