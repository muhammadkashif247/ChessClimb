// Checks manifest.json against the required keys for the launch film (STORYBOARD.md, asset contract + v2).
// Usage: node marketing/demo-video/capture/validate-manifest.mjs
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../remotion/public/capture');
const m = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
const problems = [];
const need = (cond, msg) => { if (!cond) problems.push(msg); };

const stillReq = {
  'progress-light': ['chart', 'habits', 'habitRow0', 'habitRow1', 'habitRow2', 'weakness'],
  'progress-dark': ['chart', 'habits', 'habitRow0', 'habitRow1', 'habitRow2', 'weakness'],
  'lessons-light': ['list', 'firstLesson'],
  'lessons-dark': ['list', 'firstLesson'],
  'lesson-dark': ['title', 'body'],
  'review-step-light': ['board', 'evalBar', 'moveList', 'coachLine', 'glyphBlunder', 'nextButton', 'bestButton', 'boardGlyph'],
  'review-step-dark': ['board', 'evalBar', 'moveList', 'coachLine', 'glyphBlunder', 'nextButton', 'bestButton', 'boardGlyph'],
  'today-light': ['heading', 'plan', 'startButton'],
  'today-dark': ['heading', 'plan', 'startButton'],
  'games-dark': ['list'],
};
for (const [name, keys] of Object.entries(stillReq)) {
  const s = m.stills[name];
  need(s, `missing still ${name}`);
  if (!s) continue;
  need(existsSync(join(root, s.file)), `file missing ${s.file}`);
  for (const k of keys) need(s.boxes?.[k], `still ${name} missing box ${k}`);
}
const rs = m.clips['review-step'];
need(rs, 'missing clip review-step');
if (rs) {
  need(rs.boxes.boardGlyph, 'review-step clip missing boardGlyph');
  need(Object.keys(rs.boxes).some((k) => k.startsWith('glyph:')), 'review-step clip has no glyph:<ply> boxes');
}
const clipReq = { analysis: ['pill', 'panel', 'counter'], puzzle: [], assistant: [] };
for (const [name, keys] of Object.entries(clipReq)) {
  const c = m.clips[name];
  need(c, `missing clip ${name}`);
  if (!c) continue;
  need(existsSync(join(root, c.file)), `file missing ${c.file}`);
  for (const k of keys) need(c.boxes?.[k], `clip ${name} missing box ${k}`);
}
need(m.facts?.habit?.key && m.facts.habit.name, 'missing facts.habit');
const habitKey = m.facts?.habit?.key;
need(!habitKey || m.stills['progress-dark']?.boxes?.[habitKey], `facts.habit.key ${habitKey} not a progress-dark box`);

console.log(problems.length ? `FAIL (${problems.length})\n- ${problems.join('\n- ')}` : 'OK: all required keys present');
console.log('facts.habit:', JSON.stringify(m.facts?.habit));
console.log('stills:', Object.keys(m.stills).join(', '));
console.log('clips:', Object.keys(m.clips).join(', '));
