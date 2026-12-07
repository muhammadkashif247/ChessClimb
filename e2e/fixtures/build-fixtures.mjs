// Builds the committed chess.com fixtures for the E2E mock (e2e/fixtures/chesscom/).
// Source: the monthly archives of the project owner's own account (SOURCE below).
// Lookup per month: $CHESSCOM_RAW_DIR/games/{yyyy}-{mm}.json if present, otherwise the live
// chess.com API (one request at a time, with a User-Agent). Raw data is never written to disk.
// Run: node e2e/fixtures/build-fixtures.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, 'chesscom');
const RAW_DIR = process.env.CHESSCOM_RAW_DIR
  ?? '/private/tmp/claude-501/s/144641821204/scratchpad/chess';
const SOURCE = 'kashifrb';
const MOCK_ORIGIN = 'http://mock-chesscom:8090';
const LOSS_OK = ['win', 'agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'];

const USERS = {
  e2e_player: {
    playerId: 900001,
    months: [['2025', '02'], ['2025', '03'], ['2025', '04']],
    perMonth: 40,
  },
  e2e_other: {
    playerId: 900002,
    months: [['2026', '08']],
    perMonth: 10,
  },
};

async function loadMonth(y, m) {
  const local = join(RAW_DIR, 'games', `${y}-${m}.json`);
  if (existsSync(local)) return JSON.parse(readFileSync(local, 'utf8')).games;
  const url = `https://api.chess.com/pub/player/${SOURCE}/games/${y}/${m}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'ChessClimb-fixtures/0.1' } });
  if (!res.ok) throw new Error(`fetch ${url} failed: ${res.status}`);
  await new Promise((r) => setTimeout(r, 300));
  return (await res.json()).games;
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const nameRe = (name) => new RegExp(`(?<![A-Za-z0-9_])${escapeRe(name)}(?![A-Za-z0-9_])`, 'gi');
const fakeUuid = (name) => {
  const h = createHash('sha1').update(`uuid:${name}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

// Replaces every username (own account -> e2e name, opponents -> opp_N) and drops chess.com
// player uuids. Raw names must not survive: checked by assertClean().
function anonymize(game, nameMap) {
  let s = JSON.stringify(game);
  for (const [from, to] of nameMap) s = s.replace(nameRe(from), to);
  const g = JSON.parse(s);
  for (const side of ['white', 'black']) g[side].uuid = fakeUuid(g[side].username);
  return g;
}

function assertClean(text, rawNames) {
  for (const raw of rawNames) {
    if (nameRe(raw).test(text)) throw new Error(`raw username "${raw}" left in fixture`);
  }
  if (/kashif/i.test(text)) throw new Error('owner name left in fixture');
}

function isRapid600(g) {
  return g.time_class === 'rapid' && g.time_control === '600' && g.rules === 'chess';
}

function outcome(g, user) {
  const me = g.white.username === user ? g.white : g.black;
  const plies = (g.pgn.match(/\[%clk /g) || []).length;
  const loss = !LOSS_OK.includes(me.result);
  return { url: g.url, end_time: g.end_time, rating: me.rating, result: me.result,
    win: me.result === 'win', loss, plies,
    resignedLoss: loss && me.result === 'resigned', timeoutLoss: loss && me.result === 'timeout',
    shortLoss: loss && plies <= 40, earlyResign: loss && me.result === 'resigned' && plies < 80 };
}

function profileFor(username, playerId) {
  return {
    avatar: null, player_id: playerId, '@id': `https://api.chess.com/pub/player/${username}`,
    url: `https://www.chess.com/member/${username}`, name: null, username, followers: 0,
    country: 'https://api.chess.com/pub/country/XX', last_online: 1767225600,
    joined: 1672531200, status: 'basic', is_streamer: false, verified: false,
    league: 'Basic', streaming_platforms: [], location: '',
  };
}

// Only the fields the API reads: chess_rapid.last.rating and tactics.highest.rating.
function statsFor(outcomes) {
  const last = outcomes[outcomes.length - 1];
  const wins = outcomes.filter((o) => o.win).length;
  const losses = outcomes.filter((o) => o.loss).length;
  const best = outcomes.reduce((a, o) => (o.rating > a.rating ? o : a));
  return {
    chess_rapid: {
      last: { rating: last.rating, date: last.end_time, rd: 60 },
      best: { rating: best.rating, date: best.end_time, game: best.url },
      record: { win: wins, loss: losses, draw: outcomes.length - wins - losses },
    },
    tactics: { highest: { rating: 1316, date: last.end_time } },
  };
}

function writeJson(path, data) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`);
}

async function buildUser(username, cfg) {
  const games = [];
  const monthCounts = [];
  for (const [y, m] of cfg.months) {
    const picked = (await loadMonth(y, m)).filter(isRapid600)
      .sort((a, b) => a.end_time - b.end_time).slice(0, cfg.perMonth);
    monthCounts.push([`${y}/${m}`, picked.length]);
    games.push({ y, m, picked });
  }
  // Opponent names: first-seen order, so the mapping is stable on re-runs.
  const nameMap = new Map([[SOURCE, username]]);
  const rawNames = [SOURCE];
  for (const { picked } of games) {
    for (const g of picked) {
      for (const side of ['white', 'black']) {
        const raw = g[side].username;
        if (raw.toLowerCase() === SOURCE) continue;
        if (!rawNames.includes(raw)) rawNames.push(raw);
        if (!nameMap.has(raw)) nameMap.set(raw, `opp_${nameMap.size}`);
      }
    }
  }
  const base = join(OUT, username);
  const outcomes = [];
  for (const { y, m, picked } of games) {
    const anon = picked.map((g) => anonymize(g, nameMap));
    assertClean(JSON.stringify(anon), rawNames);
    writeJson(join(base, 'games', y, `${m}.json`), { games: anon });
    for (const g of anon) outcomes.push(outcome(g, username));
  }
  outcomes.sort((a, b) => a.end_time - b.end_time);
  writeJson(join(base, 'profile.json'), profileFor(username, cfg.playerId));
  writeJson(join(base, 'stats.json'), statsFor(outcomes));
  writeJson(join(base, 'archives.json'), {
    archives: cfg.months.map(([y, m]) => `${MOCK_ORIGIN}/pub/player/${username}/games/${y}/${m}`),
  });
  return { username, monthCounts, outcomes };
}

function summarize({ username, monthCounts, outcomes }) {
  const c = (k) => outcomes.filter((o) => o[k]).length;
  const lines = [
    `${username}: ${outcomes.length} games, months ${monthCounts.map(([k, n]) => `${k}=${n}`).join(' ')}`,
    `  wins=${c('win')} losses=${c('loss')} resigned_losses=${c('resignedLoss')} timeout_losses=${c('timeoutLoss')}`,
    `  short_losses(<=20 moves)=${c('shortLoss')} early_resign_losses(<40 moves)=${c('earlyResign')}`,
    `  last game rating=${outcomes[outcomes.length - 1].rating}`,
  ];
  console.log(lines.join('\n'));
  return outcomes;
}

const results = [];
for (const [username, cfg] of Object.entries(USERS)) {
  results.push(await buildUser(username, cfg));
}
for (const r of results) summarize(r);

const player = results.find((r) => r.username === 'e2e_player');
const need = {
  resignedLoss: player.outcomes.some((o) => o.resignedLoss),
  timeoutLoss: player.outcomes.some((o) => o.timeoutLoss),
  shortLoss: player.outcomes.some((o) => o.shortLoss),
  win: player.outcomes.some((o) => o.win),
};
const missing = Object.entries(need).filter(([, ok]) => !ok).map(([k]) => k);
if (missing.length) throw new Error(`e2e_player lacks special cases: ${missing.join(', ')}`);
console.log(`fixtures written to ${OUT}`);
