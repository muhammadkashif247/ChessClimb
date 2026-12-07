import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createMockChessCom } from './server.mjs';

let server;
let base;

before(async () => {
  server = createMockChessCom();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

const post = (path, data) => fetch(`${base}${path}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(data),
});

test('profile carries an ETag that is the sha1 of the body', async () => {
  const res = await fetch(`${base}/pub/player/e2e_player`);
  assert.equal(res.status, 200);
  const body = await res.text();
  assert.equal(res.headers.get('etag'), `"${createHash('sha1').update(body).digest('hex')}"`);
  assert.equal(JSON.parse(body).username, 'e2e_player');
  assert.equal(JSON.parse(body).player_id, 900001);
});

test('If-None-Match with the current ETag gets 304 with no body', async () => {
  const first = await fetch(`${base}/pub/player/e2e_player/stats`);
  const etag = first.headers.get('etag');
  await first.text();
  const again = await fetch(`${base}/pub/player/e2e_player/stats`, { headers: { 'If-None-Match': etag } });
  assert.equal(again.status, 304);
  assert.equal(await again.text(), '');
});

test('archives list the three fixture months on the mock host', async () => {
  const res = await fetch(`${base}/pub/player/e2e_player/games/archives`);
  const { archives } = await res.json();
  assert.deepEqual(archives, [
    'http://mock-chesscom:8090/pub/player/e2e_player/games/2025/02',
    'http://mock-chesscom:8090/pub/player/e2e_player/games/2025/03',
    'http://mock-chesscom:8090/pub/player/e2e_player/games/2025/04',
  ]);
});

test('a monthly archive returns its games', async () => {
  const res = await fetch(`${base}/pub/player/e2e_player/games/2025/02`);
  const { games } = await res.json();
  assert.equal(games.length, 40);
  assert.ok(games.every((g) => g.time_control === '600' && g.time_class === 'rapid'));
});

test('unknown user and unknown month are 404', async () => {
  assert.equal((await fetch(`${base}/pub/player/nobody_here`)).status, 404);
  assert.equal((await fetch(`${base}/pub/player/e2e_player/games/1999/01`)).status, 404);
});

test('location override changes the profile and its ETag, reset clears it', async () => {
  const before = await fetch(`${base}/pub/player/e2e_other`);
  const beforeEtag = before.headers.get('etag');
  assert.equal(JSON.parse(await before.text()).location, '');

  const set = await post('/__control/location', { username: 'e2e_other', location: 'climb-abc123' });
  assert.equal(set.status, 200);

  const after1 = await fetch(`${base}/pub/player/e2e_other`, { headers: { 'If-None-Match': beforeEtag } });
  assert.equal(after1.status, 200, 'changed location must not be a 304');
  assert.equal(JSON.parse(await after1.text()).location, 'climb-abc123');

  await post('/__control/reset', {});
  const after2 = await fetch(`${base}/pub/player/e2e_other`);
  assert.equal(JSON.parse(await after2.text()).location, '');
});

test('location control rejects a missing username', async () => {
  const res = await post('/__control/location', { location: 'x' });
  assert.equal(res.status, 400);
});
