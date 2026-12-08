# 15 · Faster sync and analysis, a live analyser, and honest guidance

**Stockfish stays in the browser.** A server engine would cost money per user and would not scale on the free tier (spec 09).
Instead, the browser analysis adapts to each device.

**Rules:**
- No hard-coded "one size": every limit comes from the device profile.
- Never use the whole machine.
- Always degrade safely when a browser API is missing.

## 1. Download (API, `sync/`)
- **Newest month first.** `archives::next_month` walks the months from newest to oldest. The cursor logic is mirrored, and the "complete" rule is unchanged. The newest 100 games then arrive first, so analysis can start after one or two months.
- **Several months per `/sync/step`:**
  - The step keeps fetching the next month (serially, through the same `ChessComClient`, with ETags and the User-Agent) until a time budget is spent.
  - Each month is still stored in its own transaction, exactly as today.
  - The budget is `SYNC_STEP_BUDGET_MS` (env, default 8000; add it to `.env.example`).
  - Stop before starting a month when `elapsed + slowest month so far > budget`.
  - Always do at least one month.
  - On 429 or 5xx, stop the step and return the progress so far (the existing backoff and retry handles the rest).
- **Response shape:** unchanged. `months_done` grows by the number of months stored.
- **Tests:** newest-first order; several months in one step within the budget; the budget is respected with a slow mock; stats are fetched at the end of the round as today.

## 2. Adaptive analysis (web, `lib/engine/`, `lib/runner/`)

### Device profile: `lib/engine/device.ts`
**Inputs, each optional with a safe fallback:**
- `navigator.hardwareConcurrency` (fallback 2);
- `navigator.deviceMemory` (fallback unknown);
- phone (`matchMedia('(pointer: coarse)')` plus a narrow screen);
- `navigator.getBattery()` (`charging` and `level`; fallback unknown);
- `navigator.connection?.saveData`.

**Speed test:**
- A one-off benchmark: one engine searches the start position with `go nodes 300000`. Nodes per second (nps) is read from the engine's last `info ... nps` line, or computed from the elapsed time.
- Stored as `cc:engine:profile` = `{nps, measuredAt, ua}`.
- Re-measured after 14 days or when `navigator.userAgent` changes.
- In E2E the node scale applies, as usual.

### Plan: `lib/engine/plan.ts`, pure and unit-tested
Gives `{workers, maxWorkers, nodes, background, reasons: string[]}`.

**`maxWorkers`:**
- Start from `cores - 1` (at least 1), with a cap of 4 on desktop and 2 on phones.
- Memory known and ≤ 2 GB → 1.
- Memory known and ≤ 4 GB → at most 2.
- Save-data on → 1.
- On battery, not charging, and level < 0.3 → 1.
- On battery and not charging, otherwise → at most 2.
- User's "Use less power" setting (`cc:engine:lowpower`) → 1.

**`nodes`:** `clamp(round(nps × 0.15), 60_000, 150_000)`, where 0.15 s per position is the target and 60k the quality floor. With no benchmark yet, use 80,000.

**`background`:** analysis keeps running in a hidden tab only on a desktop that is charging, or whose battery is unknown. Otherwise a hidden tab pauses, as today.

**`reasons`:** short user-facing lines for the panel, for example:
- "Using 3 of 8 CPU cores"
- "On battery: using fewer cores"
- "Phone: up to 2 engines"
- "Depth set for this device's speed"

**Workers at start:** `workers = maxWorkers`.

### Engine pool: `lib/engine/pool.ts`
- `maxWorkers` instances of the existing `Engine` class, each with its own worker transport.
- Separate from `getEngine()`, which stays as the single interactive engine for review, play and the analysis board.
- Workers are created lazily and terminated when analysis is idle for 60 seconds.

### Runner: `lib/runner/analysis.ts`, split if it goes over about 200 lines
- **Parallel queue:** the queue is fetched with `n = workers × 2`. Each active worker takes the next game; games still post one at a time as each one finishes.
- **No repeat positions:** a session cache maps a FEN (move counters stripped) to its Eval. It is capped at 5,000 entries, evicting the oldest first. A cached position is never sent to an engine.
- **Adapts while it runs:**
  - A `PerformanceObserver('longtask')` watches the page (where supported).
  - More than 3 long tasks in 10 seconds drops one active worker, never below 1.
  - 60 seconds without one adds a worker back, up to `maxWorkers`.
  - Without long-task support there is no adapting.
- **Pauses:**
  - It pauses while a review is open (`reviewActive`), as today.
  - It pauses when the tab is hidden, unless `background` allows it.
  - A user pause comes from the panel.
- **Overlap with download:** `RunnerMount` kicks the analysis after every sync step that stored games, not only when the sync ends.

**Live state** for the panel, through the existing `useSyncExternalStore` store:
```ts
{
  deepDone, deepTotal, deepRemaining, running,
  paused: null | 'hidden' | 'review' | 'user',
  workers, maxWorkers, nodes, reasons,
  current: {gameId, label: string /* "vs opp, 3 Dec" */, done: number, total: number}[],
  positionsPerSecond, etaSeconds   // rolling 30 s average; eta from the remaining positions (about 80 per game)
}
```
The queue item already carries `ply_count`. Add `opp_username` and `end_time` to `AnalysisQueueItem` in the API (`analysis/queue.rs`) and the contract, for the labels.

## 3. The analyser panel and the close warning (web)
- **The badge (`AnalysisPill`)** becomes a button:
  - during sync: "Downloading 12/24 months";
  - during analysis: "Analysing 37/100";
  - when paused: "Paused 37/100".
- **The panel:** clicking the badge opens `AnalyserPanel`, a dialog. It is keyboard-accessible, `Esc` closes it, focus is trapped and then returned, and `aria-live` updates are polite and throttled to about one every 5 s.
- **The panel shows:**
  - Download: months done of total, and games so far.
  - Analysis:
    - games done of 100, as a progress bar;
    - the games in progress now, one row per engine, each with its own position bar;
    - speed in positions per second and the time left ("about 6 min");
    - engines "3 of 4", with the `reasons` lines.
  - Controls:
    - Pause / Resume.
    - A "Use less power" toggle (one engine; saved in `cc:engine:lowpower`).
  - An explanation: "Analysis runs on your device with Stockfish, so ChessClimb stays free. Keep this tab open; closing it pauses the analysis, and it continues next time you open ChessClimb. Nothing is lost."
- **Close warning:** while a sync is running, or analysis has games remaining and is not user-paused, a `beforeunload` handler asks the browser to confirm closing the tab.
  - Browsers show their own text. Our explanation is the line in the panel and on onboarding.
  - The handler is removed when idle.
- **Onboarding (`/onboarding`):**
  - It shows the same live numbers and the time left.
  - It explains that the tab must stay open.
  - It has a button that opens the panel.

## 4. Transparency and guidance (copy; follow specs/10 voice)
Plain sentences, no jargon, no blame. Add these:

- **Verify page, "Why a code in your Location?"** (a `<details>` element):
  - "It proves the chess.com account is yours without asking for your password. We only read your public chess.com profile, which anyone can see."
  - "You can clear the Location field once you're signed in."
  - "The code works for 30 minutes."
  - "chess.com can take a moment to show changes. If Verify says it can't see the code, wait a minute and press Verify again."
- **Login page, "What ChessClimb uses":**
  - "your public chess.com games and profile;"
  - "no password;"
  - "your training data is stored to coach you;"
  - "you can delete everything from Me at any time."
  - Plus a link to `/how-it-works`.
- **AI settings page, "Where your key lives":**
  - "Your key is saved only in this browser, on this device. It goes straight from your browser to {provider}; ChessClimb's servers never see it."
  - "If you clear your browsing data, use private mode, or switch device, the key is gone and you'll need to paste it again."
  - "Set a spending limit on your provider account."
  - Show it under the key field.
- **New public page `/how-it-works`, "How ChessClimb works":**
  1. **Your games:** we read your public chess.com games through the official public API. We fetch one month at a time, as chess.com asks.
  2. **Analysis:** Stockfish runs on your device. We keep move-by-move results only for your newest 100 games.
  3. **Training:** everything in "From your games" comes from that analysis.
  4. **AI coach:** optional. You use your own key; it stays in your browser and goes only to your provider. The AI explains engine facts and never invents moves.
  5. **Your data:** what we store (game summaries, analysis of your newest 100 games, puzzles from your mistakes, progress) and how to delete it (Me → Delete account).
  6. **Signing in on another device:** use a device code from Me.

  Link it from the site footer and from the Me page.
- **Me page, "Your data":** a short summary, a link to `/how-it-works`, and the existing delete button.

## Tests
- **Rust:** sync order and the step budget.
- **Web unit:**
  - `plan.ts`: every rule, plus the fallbacks when APIs are missing;
  - the device profile cache and re-measure rules;
  - the pool size;
  - the FEN cache;
  - parallel drain with fake engines: every game posted once, the worker count respected, drop and add on long tasks;
  - the `beforeunload` add and remove;
  - the panel rendering from a state;
  - the copy present on each page.
- **E2E:**
  - the badge opens the panel and shows the progress;
  - Pause and Resume;
  - `/how-it-works` loads without sign-in;
  - the verify page shows the "Why a code" explainer;
  - the AI settings page shows the key notice.
