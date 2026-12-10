import type { Manifest } from '../manifest/types';

// Placeholder geometry for the Preview composition only. Not used by Launch; real boxes come from public/capture/manifest.json.
const reviewBoxes = {
  board: { x: 120, y: 140, w: 720, h: 720 },
  evalBar: { x: 856, y: 140, w: 24, h: 720 },
  moveList: { x: 1000, y: 140, w: 400, h: 520 },
  coachLine: { x: 1000, y: 700, w: 800, h: 120 },
  glyphBlunder: { x: 1200, y: 330, w: 40, h: 40 },
  nextButton: { x: 1000, y: 900, w: 160, h: 56 },
  bestButton: { x: 1200, y: 900, w: 160, h: 56 },
};

export const fixtureManifest: Manifest = {
  viewport: { width: 1920, height: 1080, scale: 2 },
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
      },
    },
    'progress-light': { file: 'stills/progress-light.png', boxes: {} },
    'games-dark': { file: 'stills/games-dark.png', boxes: {} },
  },
  clips: {
    'review-step': {
      file: 'clips/review-step.webm',
      durationMs: 9000,
      events: [
        { tMs: 1200, type: 'click', x: 1080, y: 928, label: 'Next' },
        { tMs: 4000, type: 'click', x: 1280, y: 928, label: 'Best' },
        { tMs: 7000, type: 'click', x: 1280, y: 928 },
      ],
      boxes: reviewBoxes,
    },
    puzzle: {
      file: 'clips/puzzle.webm',
      durationMs: 6000,
      events: [
        { tMs: 2000, type: 'drag', x: 700, y: 600 },
        { tMs: 3500, type: 'drag', x: 700, y: 400 },
        { tMs: 5000, type: 'click', x: 1500, y: 340 },
      ],
      boxes: {
        board: { x: 560, y: 140, w: 640, h: 640 },
        status: { x: 1280, y: 300, w: 500, h: 120 },
      },
    },
    assistant: {
      file: 'clips/assistant.webm',
      durationMs: 6000,
      events: [
        { tMs: 1000, type: 'type', x: 1300, y: 895 },
        { tMs: 4000, type: 'click', x: 1180, y: 500 },
      ],
      boxes: {
        panel: { x: 1040, y: 120, w: 800, h: 840 },
        input: { x: 1080, y: 860, w: 600, h: 70 },
        reply: { x: 1080, y: 360, w: 720, h: 300 },
        moveLink: { x: 1100, y: 480, w: 160, h: 40 },
      },
    },
  },
};
