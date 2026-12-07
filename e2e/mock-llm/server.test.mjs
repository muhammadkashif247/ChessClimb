import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createMockLlm, factsFrom } from './server.mjs';

let server;
let base;

before(async () => {
  server = createMockLlm();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

const chat = (body) => fetch(`${base}/v1/chat/completions`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ model: 'mock-model', ...body }),
});

const schemaBody = (name, userContent) => ({
  messages: [
    { role: 'system', content: 'You are a coach.' },
    { role: 'user', content: userContent },
  ],
  response_format: { type: 'json_schema', json_schema: { name, strict: true, schema: {} } },
});

const facts = JSON.stringify({ fen: 'x', played_san: 'Qh5', best_san: 'Nf3', pv_san: ['Nf3'] });

test('move_explanation echoes played_san and best_san from the facts', async () => {
  const res = await chat(schemaBody('move_explanation', `Explain this. Facts: ${facts}`));
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.choices[0].finish_reason, 'stop');
  const expl = JSON.parse(data.choices[0].message.content);
  assert.match(expl.summary, /Qh5/);
  assert.match(expl.what_went_wrong, /Qh5/);
  assert.match(expl.better_idea, /Nf3/);
  assert.doesNotMatch(JSON.stringify(expl), /\{\{/);
});

test('lesson fixture has 3 sections and 3 quiz items with solutions', async () => {
  const res = await chat(schemaBody('lesson', 'Make a lesson'));
  const lesson = JSON.parse((await res.json()).choices[0].message.content);
  assert.equal(lesson.sections.length, 3);
  assert.equal(lesson.quiz.length, 3);
  for (const item of lesson.quiz) {
    assert.ok(item.fen);
    assert.ok(item.solution_uci.length >= 1);
    assert.match(item.solution_uci[0], /^[a-h][1-8][a-h][1-8][qrbn]?$/);
  }
});

test('scenario_debrief fixture has the verdict, key_moment and tip fields', async () => {
  const res = await chat(schemaBody('scenario_debrief', 'Debrief'));
  const d = JSON.parse((await res.json()).choices[0].message.content);
  assert.ok(d.verdict && d.key_moment && d.tip);
});

test('unknown schema name is a 400', async () => {
  assert.equal((await chat(schemaBody('nope', 'x'))).status, 400);
});

test('chat without a schema returns the coach echo with the first 40 chars', async () => {
  const msg = 'Why do I keep losing pieces in the middlegame every week?';
  const res = await chat({ messages: [{ role: 'user', content: msg }] });
  const data = await res.json();
  assert.equal(data.choices[0].message.content, `Coach reply: ${msg.slice(0, 40)}`);
});

test('factsFrom falls back to regex when the message is not JSON', () => {
  const f = factsFrom([{ role: 'user', content: 'Facts "played_san": "e5" and "best_san": "Bxf6" here' }]);
  assert.equal(f.played_san, 'e5');
  assert.equal(f.best_san, 'Bxf6');
});

test('fail count makes the next N chat calls 429, then calls succeed', async () => {
  const set = await fetch(`${base}/__control/fail`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ count: 2 }),
  });
  assert.equal(set.status, 200);
  const statuses = [];
  for (let i = 0; i < 3; i += 1) {
    statuses.push((await chat(schemaBody('scenario_debrief', 'Debrief'))).status);
  }
  assert.deepEqual(statuses, [429, 429, 200]);
});

test('reset clears any remaining failures', async () => {
  await fetch(`${base}/__control/fail`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ count: 5 }),
  });
  await fetch(`${base}/__control/reset`, { method: 'POST' });
  assert.equal((await chat({ messages: [{ role: 'user', content: 'hi' }] })).status, 200);
});
