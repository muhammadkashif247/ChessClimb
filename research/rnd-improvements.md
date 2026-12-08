# ChessClimb R&D: making it actually help, and feel like progress

Scope: read-only review of specs 00/09, api-contract, the `(app)` pages, `lib/ai/`, and the real dev DB (SELECT only).
Research note: I did not run live web searches. The citations below are established, well-known sources (named so you can check them); I mark anything I'm unsure of. No user data left the machine.

---

## 1. What exists and where it falls short

### What exists (concrete)
- **Today** (`today/page.tsx`, 92 lines): one rating card (number, "N points to 500", progress bar, 30-day sparkline, Sync button), a `PlanList` of daily items with tick circles, and ONE top weakness card. That's the whole home screen.
- **Insights** (`insights/page.tsx`): rating chart, openings table, loss methods, clock habits, weakness cards. All are descriptive snapshots of "all time".
- **Train / Learn**: two plain link-card menus (`train/page.tsx`, `learn/page.tsx`). Drill, scenarios, openings, lessons, coach. Puzzles, ladder and goals live at their own routes.
- **Ladder** (`ladder/`): rungs of 100 rating points. **Goals**: weekly, templated, auto-checked (spec 05).
- **AI** (`lib/ai/`): `explain.ts` (one move explanation in review), `debrief.ts` (scenario debrief), `lesson.ts` (generated lesson), `coach.ts` (chat). Grounded + validated + template fallback. Technically sound.
- **Back end facts we already have:** per-move labels (best/good/inaccuracy/mistake/blunder), `game_tags` (opening_error, hung_piece, ...), clocks, weakness metrics with band benchmarks, srs_items, puzzle_attempts, goals, lesson_progress.

### Real data (the one user)
- 1,096 games, 948 rapid, rating 354-941 over time. Only **212 analysed** (spec says latest 100 deep + background).
- Last 8 weeks: 2, 2, 1, 10 games per week. Played on **11 distinct days in the last 90**. This is a lapsed, bursty user. The product has to win him back, not just show him charts.
- Weakness profile (two snapshots): `opening` (2.5-2.6 errors/game), `transfer` (puzzle rating ~735-840 above game rating), `time_use` (53-57% of losses with half the clock unused, ~10 s/move). Blunders 2.7-2.9/game, missed tactics ~1.1-1.3/game.
- Engagement with training is nearly zero: **6 puzzle attempts, 5 SRS items, 2 lessons, 2 scenario runs**. Weekly goals sit at 0/50 puzzles, 0/3 reviews, 0/3 scenarios. One goal shows `7/5 done`.
- Two near-identical profile rows exist (different counts), so profiles are snapshots; **we keep history of profiles only implicitly**. That matters for "before vs after" proof (see ideas P1, I1).

### Where it falls short (the user's two complaints)

**A. "The AI isn't visibly helping or guiding improvement."** Reasons found in the code:
1. AI is **reactive and buried**. Explanations appear only if you open a game review and tap a move. The coach is a blank chat box under Learn. Nothing on Today says "here is what the AI noticed about you this week". A user with no key sees templates like "The move X was a blunder" which adds nothing beyond the label.
2. The AI never **closes a loop**. It explains a mistake, but nothing then checks "did you stop making that mistake?". Guidance without feedback on outcome reads as chatter.
3. The coach has no **action buttons**. Replies are text; it can't say "do these 5 puzzles" and hand you a button that starts them. The context (`contextText`) includes the weakness keys but no trend data, so answers are generic.
4. Facts are gathered for the *last 5 games* only. It cannot say "you've hung a piece in 4 of your last 10 games, vs 7 of 10 a month ago".
5. Free-text chat for a 400-900 player is a weak interface: beginners don't know what to ask (blank-page problem).

**B. "Dashboards don't feel like real progress."**
1. Today shows **rating only**, and rating at 400-900 is noisy and often flat for weeks. The one metric shown is the slowest-moving and the most discouraging.
2. **No process metrics.** The weakness profile already has blunders/game, hung pieces/game, avg seconds/move, but they're shown as a static score, not as a trend ("2.9 -> 2.1 blunders per game over 4 weeks").
3. **No before/after, no personal bests, no wins.** Nothing celebrates "first game with zero blunders" or "longest you've used the clock".
4. **No streak or consistency view.** For a user who plays 1-10 games a week there's no way to see or protect a rhythm.
5. Weekly goals exist but are **not on Today** (only the plan is), have no reward state, and `done` goals just sit there. Plan items are mostly links to other pages; completing one doesn't do anything visible.
6. The plan is a long list of up to six items. Too much choice on a lapsed user's first screen. One clear "do this next" is missing.
7. Insights are all-time totals; weakness is "top 3 with score" with no "this is improving / worsening" arrow.
8. Train and Learn are menu pages that make the user decide what to do, instead of the app deciding from his weaknesses.
9. Puzzles: 6 attempts in total. The "transfer" gap (puzzles ~1300 vs games ~490) says he can solve puzzles when told "there is a tactic here", but doesn't see them in games. Generic puzzles don't fix that; his **own blunders** and "find the threat" prompts do (specs have both, but they aren't surfaced as the main path).

---

## 2. Research basis (what I rely on)

- **Deliberate practice** (Ericsson, Krampe & Tesch-Römer 1993): improvement comes from focused practice on specific weaknesses with immediate feedback, not from playing volume. Chess-specific: Charness et al. 2005 found serious solitary study hours predicted rating better than tournament play time. Not a guarantee at 400-1200, but the direction is consistent.
- **Retrieval practice** (Roediger & Karpicke 2006): trying to recall beats re-reading. For chess: solve-from-position beats "read the explanation".
- **Spaced repetition** (Cepeda et al. 2006; Chessable's whole model): revisit items at growing gaps. Own-blunder positions are ideal cards.
- **Pattern recognition / chunking** (de Groot; Chase & Simon 1973): strength is a large library of recognised patterns. Tactics reps at the player's level build it.
- **What moves 400-1200 players** (consensus of coaches and Lichess/chess.com community writing, not one rigorous study, so treat as strong heuristic): stop hanging pieces and missing 1-2 move tactics (blunder check habit), take time on moves, learn a few simple openings, convert won positions, play longer time controls, review own losses. The data above fits this: ~2.8 blunders/game and 10 s per move.
- **Self-determination theory** (Deci & Ryan): motivation holds when people feel competence, autonomy, relatedness. Progress UI should show competence; avoid control/pressure.
- **Habit and goal-gradient effects:** people try harder as a visible goal gets close (Kivetz et al. 2006, coffee-card study). Small daily goals and visible partial progress work.
- **Duolingo public write-ups** (their blog/engineering posts, not peer-reviewed): streaks, daily goals and the streak freeze reduce churn; leagues drive weekly activity for some users but pressure others. I'm relying on their own reports; independent evidence is thin.
- **Strava/fitness rings/Apple Activity:** closing a daily ring and weekly recap with "personal bests" is motivating because it's a self-comparison, not a ranking.
- **Lichess:** Insights (Aimchess-style stats on your games), Puzzle Storm (short timed, score-chasing sessions), Learn (small interactive steps) and Practice. Aimchess: simple "skill scores" (tactics, endgames, time management, etc.) shown with a coach-like next-step. DecodeChess: plain-language "why" attached to engine moves; its lesson is to explain *threats and ideas*, not centipawns.
- **Ethics:** the "healthy habit" line is that streak rewards should be forgiving, optional, and never guilt the user (see section 5).

---

## 3. Ideas (22)

Legend: **Effort** S (a day or less), M (2-4 days), L (a week+). **AI?** = needs the user's key; fallback in brackets.

### 3.1 Today dashboard

**T1. One "Next step" hero card.**
- *User sees:* at the top of Today, ONE big card: "Next: 5 puzzles from your own mistakes (3 min)". A start button. Under it, "then: review your last loss". The rest of the plan collapses behind "More".
- *Why:* choice overload and decision fatigue hurt a lapsed user; deliberate practice needs a clearly specified task (Ericsson). Autonomy kept via "More".
- *Data:* `GET /plan/today` (existing). Pick the first not-done item client-side; one new field `minutes` per item is nice (S server change).
- *Effort:* S. *AI:* no.

**T2. "This week" mini-scorecard (process metrics, not rating).**
- *User sees:* three small tiles with arrows: Blunders/game (2.9 -> 2.4, green down arrow), Hung pieces/game, Avg seconds/move or "clock used". Each tile compares last 10 games vs previous 10, with a tiny sparkline.
- *Why:* rating is noisy at this level; process metrics respond within weeks and reward the behaviour we want (competence feedback, SDT). The user's complaint B1/B2.
- *Data:* needs a **new endpoint** `GET /progress/trends`: for analysed games, group by rolling window (last 10 vs previous 10): blunders, mistakes, hung_piece tag rate, avg seconds/move, % of clock used, opening_error. All come from `move_analysis`, `game_tags`, `games` (existing tables, a SQL aggregate).
- *Effort:* M. *AI:* no.

**T3. Weekly goals ring on Today.**
- *User sees:* a ring (or segmented bar) "3 of 5 goals this week" with the goals one tap away, done goals get a clear finished state and the week resets Monday.
- *Why:* goal-gradient and visible partial completion; fitness-ring pattern.
- *Data:* `GET /goals` (existing).
- *Effort:* S. *AI:* no.

**T4. "Since you started" strip.**
- *User sees:* "Day 1 rating 354 -> now 488 (+134)", "Best ever 620", games played, losses reviewed, puzzles solved. Shown honestly even when negative, framed as range.
- *Why:* long-run self-comparison; avoids day-to-day noise. For this user the history (354 -> 941) is a real story that's invisible today.
- *Data:* `/insights` rating_history (existing), counters from existing tables (new small endpoint or reuse trends).
- *Effort:* S. *AI:* no.

### 3.2 Progress and motivation loop

**P1. "Mistake-to-mastery" tracker per weakness (before/after).**
- *User sees:* each weakness card shows a status: "Hanging pieces: 0.9 -> 0.4 per game over 4 weeks. Improving" with a badge when it crosses the band benchmark ("now better than the typical 400-600 player").
- *Why:* closes the loop between practice and outcome, which is what makes coaching feel real. Directly answers complaint A2.
- *Data:* store weakness metric snapshots over time. **New table** `weakness_history(user_id, computed_at, metrics jsonb)` written whenever the profile recomputes (it already recomputes; just append). Or compute from games with the trends endpoint. Benchmarks: `data/band-benchmarks.json` (existing).
- *Effort:* M. *AI:* no.

**P2. Personal bests and "firsts".**
- *User sees:* small toast/card on Today after a sync: "New best: game with 0 blunders", "First game over 5 minutes used per side", "Longest win streak: 3".
- *Why:* personal-best celebration is the Strava mechanic; it's a self-comparison, which supports competence without ranking.
- *Data:* computed from games + analysis; a `records` JSON on profile or computed in `/progress/trends`.
- *Effort:* M. *AI:* no.

**P3. Gentle consistency streak ("weeks active", not "days").**
- *User sees:* "4 weeks in a row with 3+ training sessions" with 1 free rest day / skip per week built in. Never a loss-aversion banner.
- *Why:* Duolingo reports streaks lift retention; but this user plays on 11 days out of 90. A daily streak would be broken on day 2 and feel like failure. Weekly cadence matches his real rhythm and is a softer commitment.
- *Data:* `puzzle_attempts`, `lesson_progress`, `scenario_runs`, games reviewed (`reviewed_at`). New small endpoint or part of trends.
- *Effort:* M. *AI:* no.

**P4. Rung "milestones" inside the 100-point ladder.**
- *User sees:* the 100-point rung split into 25-point checkpoints with a small win at each ("525!"), plus an honest line: "Typical players take ~N weeks per rung".
- *Why:* goal-gradient; at +1 point per few games, 100 points feels remote. I could not source a reliable "typical weeks per rung" figure, so only show it if computed from the user's own history.
- *Data:* `/ladder` (existing). Client-side.
- *Effort:* S. *AI:* no.

**P5. Weekly recap (in-app, Monday).**
- *User sees:* a "Your week" card: games played, blunders vs last week, best moment, one thing to try next week, goals hit. Shareable as an image is optional (skip).
- *Why:* weekly reflection + a self-comparison; Strava/Spotify-style recap. Replaces the notification we cannot send for free.
- *Data:* trends endpoint (T2) + goals.
- *Effort:* M. *AI:* optional. AI writes two sentences from the supplied numbers, validated to include only given numbers. Fallback: template ("You played 10 games, blunders went 2.9 -> 2.4").

### 3.3 Insights

**I1. Trend instead of totals.**
- *User sees:* every insight panel gets a "last 10 vs earlier" toggle and arrows. Loss methods: "Time-outs: 12% -> 5%".
- *Why:* totals hide change; trends show progress and regressions early.
- *Data:* the same trends aggregate, extended per panel.
- *Effort:* M. *AI:* no.

**I2. "Where do your mistakes happen?" move-phase and clock heat.**
- *User sees:* a simple strip: Opening / Middlegame / Endgame with blunders per game in each, plus a clock chart: blunders by seconds spent on the move ("fast moves under 5 s: 35% blunder rate vs 12% when you took 15 s+").
- *Why:* turns "play slower" into proof from the user's own data, the strongest nudge to change time use. The profile already shows `fast_blunder_share`, so the data exists.
- *Data:* new endpoint `GET /insights/mistakes` aggregating `move_analysis` by phase and clock spent (needs per-move time from `my_clocks`; analysis already stores labels by ply).
- *Effort:* M. *AI:* no.

**I3. "Your 3 recurring mistake patterns" with examples.**
- *User sees:* cards like "You often leave a piece undefended after developing" with 3 real positions from his games (click to replay the board).
- *Why:* pattern-level feedback gives chunking targets. Examples from own games are more memorable than generic ones.
- *Data:* `game_tags` + `move_analysis`; group by tag, pick 3 recent examples. New endpoint or reuse own-blunder puzzles list.
- *Effort:* M. *AI:* optional. One-line name per pattern from engine tags. Fallback: tag names with templated text.

**I4. Opening report that tells you what to do.**
- *User sees:* openings table sorted by "cost" (games x loss rate) with one action per row: "Drill this line" / "Switch to X". The user's profile says opening errors are the top weakness (2.6/game) yet no opening is the clear fix.
- *Why:* actionable insight beats a table.
- *Data:* `/insights` openings (existing), `/openings/drill`.
- *Effort:* S-M. *AI:* no.

### 3.4 Training

**R1. Daily "Your mistakes" session as the default train mode (own-blunder SRS).**
- *User sees:* one button: "Fix 5 of your mistakes". Positions from his own games; solve the move; wrong -> short reason (engine line + template/AI text); schedule the card for later; right -> longer gap.
- *Why:* retrieval practice + spaced repetition + deliberate practice on the player's actual errors. This is the best-supported lever in the research. The user has 212 analysed games and 601 blunders to mine, yet 5 SRS items.
- *Data:* own-blunder puzzles and `srs_items` already exist (spec 05). Needs the session flow ("5 cards, done, see what's next due") and a due-count badge. Existing endpoints; maybe `GET /puzzles/next?source=own` filter.
- *Effort:* M. *AI:* optional for the "why". Fallback: engine best line + template from the label/tag.

**R2. "Blunder check" pre-move pause practice.**
- *User sees:* in puzzles/scenarios, a one-tap prompt before moving: "What does their last move threaten?" (the Safety drill pattern, already built) used inside normal puzzle sets as every 3rd item.
- *Why:* transfer: he solves puzzles (1316) but blunders in games (488). Practising the *check habit* attacks the gap directly. This habit is also recommended by most coach material for this level (heuristic).
- *Data:* `/drill/next` (existing).
- *Effort:* S (fold into plan). *AI:* no.

**R3. Slow-move challenge in real games ("time bank").**
- *User sees:* a goal "Use at least 5 minutes in 3 games", with after-sync feedback: "Game vs X: used 6:12. You also found 2 more tactics than usual."
- *Why:* time use is a top weakness (10 s/move, 53% losses with half the clock left); a behavioural goal with immediate after-game feedback is deliberate practice outside the app. The `clock_use_games` goal kind exists (spec 05) but is not weighted by this user's weaknesses (his goals show hung_piece rather than time_use).
- *Data:* existing goals. Make top-3 weakness mapping choose it. (Check `refresh_goals` picks `time_use` when it is top.)
- *Effort:* S. *AI:* no.

**R4. Puzzle sessions with a short finish line ("Storm-lite" 3 minutes).**
- *User sees:* optional 3-minute timed set with a personal best score; not mandatory.
- *Why:* Lichess Puzzle Storm popularity shows short, score-chasing runs get repeat use. For tactics speed. Keep optional, don't punish failures.
- *Data:* `/puzzles/next`, `/puzzles/attempts/bulk` (existing); score kept in localStorage or attempts.
- *Effort:* M. *AI:* no.

### 3.5 AI coach

**A1. "Coach's note" on Today: one weekly diagnosis with one action.**
- *User sees:* a short card: "This week's focus: slow down in the opening. In 6 of your last 10 games your first 10 moves took under 40 seconds and cost you a piece. Try: spend 20 s on moves 5-10." A button starts the matching drill.
- *Why:* makes the AI *visible* on the home screen, proactive, specific, with one action (deliberate practice needs a clear target). Answers complaint A1-A3.
- *Data:* built from supplied facts only: weakness top 1, trend numbers (T2), 2-3 example games. Validation as now: only supplied numbers and moves allowed. A new `kind: 'weekly_focus'` in `grounded.ts`. Cache per week (existing `cache.ts`).
- *Effort:* M. *AI:* yes. **Fallback:** the same card from templates: `focus_text[weakness_key]` + the evidence string already in the profile ("53% of losses with half the clock unused") + the same action button. Without a key it still looks complete.

**A2. Coach chat with suggested questions and action chips.**
- *User sees:* above the box, 4 chips built from his data ("Why do I lose when I'm ahead?", "What should I fix first?", "Explain my last loss"). Replies can end with a chip like "Start 5 puzzles (hanging pieces)" that links into the app.
- *Why:* removes the blank-page problem and turns talk into a next step. Chips are chosen by us, not generated, so they can't mislead.
- *Data:* `/coach/context` (existing) plus trends in context so answers use change over time. Reply chips: the model picks from a fixed list of ids (`puzzles:hangingPiece`, `drill`, `review:<game>`), validated against the list.
- *Effort:* M. *AI:* yes. **Fallback:** chips still show; a tap on a question without a key opens a template answer from facts (weakness evidence + next step), or the "add a key" notice.

**A3. Post-sync "game summary" in one sentence.**
- *User sees:* after a new game syncs and is analysed: "Lost to a hanging bishop on move 14 (you had 3 minutes left). Review it (2 min)". Shown on Today and in the games list.
- *Why:* timely feedback on the game just played, the highest-attention moment. Keeps review short.
- *Data:* `game_tags`, worst `move_analysis` row, clocks, existing `/games` + facts endpoint. Build the one-liner from facts in code.
- *Effort:* S-M. *AI:* optional. Template does most of the work ("Biggest swing: move 14, you played Nf3?, better was Bd3. You had 3:12 left."). AI only rephrases.

**A4. Make explanations teach "the question to ask", not the evaluation.**
- *User sees:* in review: the template/AI explanation always ends in a habit question ("Before moving: which of my pieces are undefended?") and a "try it" button that sets up that position as a puzzle.
- *Why:* retrieval practice at the point of error; DecodeChess-style "ideas and threats" over numbers. Today's no-key template says "The move X was a blunder" and "Better was Y", which is too thin (templates.ts).
- *Data:* `GET /games/{id}/facts/{ply}` (existing). Improve `explainTemplate` with tag-specific lines (hung piece, missed fork, opening error) keyed off `tags`.
- *Effort:* S-M. *AI:* optional (better wording). Fallback: tag-specific templates (the upgrade itself).

### 3.6 Onboarding / first 5 minutes

**O1. "Your first insight in 60 seconds" before all analysis finishes.**
- *User sees:* right after the username code verification: stats-only results from the all-games sync (no engine): rating story, loss methods, clock habit ("half your losses end with 5+ minutes unused") with the first action ("Try this in your next game"). Engine progress runs in the background with an honest ETA.
- *Why:* time-to-value. Cheap stats exist before analysis; the user sees "this app knows me" immediately.
- *Data:* `/insights.all_games` (available before analysis? the contract says 404 `not_ready` before first analysis, so this needs the endpoint to return `all_games` with `weakness: null`; small API change).
- *Effort:* M. *AI:* no.

**O2. Set a goal in 3 taps (the "why are you here" choice).**
- *User sees:* choose a target ("Reach 600 by Feb"), weekly time (10 / 20 / 40 min), and what to avoid ("I lose to blunders / time / openings"). Seeds plan length and goal count.
- *Why:* user-chosen goals raise commitment (SDT autonomy); weekly minutes tune the plan so a lapsed player isn't given 6 tasks.
- *Data:* new small prefs (localStorage is enough for MVP, or a `users.prefs` column).
- *Effort:* M. *AI:* no.

**O3. Install prompt + "add AI key" later, not first.**
- *User sees:* the app is fully useful with no key; a soft card after the first completed session explains the key (what it unlocks, how to get a free Groq key, that it stays in the browser).
- *Why:* BYOK is a big hurdle; asking before value is shown kills conversion. Show value with templates first (also constraint-compliant).
- *Data:* none (`NoKeyNotice.tsx` exists; move its timing).
- *Effort:* S. *AI:* no.

### 3.7 Retention (no push server, no always-on)

**X1. "Welcome back" mode for lapsed users.**
- *User sees:* after >7 days away: "Good to see you. Here's a 5 minute restart" (3 own-mistake cards), no guilt language, no missed-streak shaming. Hide the full plan.
- *Why:* returning users churn if the first screen is a wall of overdue work. His 2-games-a-week pattern says this will be common.
- *Data:* last activity from `/plan/today` and games; client logic.
- *Effort:* S. *AI:* no.

**X2. Calendar-friendly reminder without a server: "Add to calendar" and PWA install.**
- *User sees:* "Remind me: Tue/Thu 7pm" generates a recurring `.ics` file they import; opt-in only.
- *Why:* we can't run push (no always-on server; Hobby cron is daily). A user-owned calendar event is a free, private reminder. Implementation cue (habit stacking, implementation intentions, Gollwitzer): "when/where" plans raise follow-through.
- *Data:* none; client-generated file.
- *Effort:* S. *AI:* no.

**X3. Optional Web Push via the daily cron (later).**
- *User sees:* a single opt-in "daily nudge if you haven't trained", capped at 3 per week, user chooses the time window.
- *Why:* reminders help, but they are the easiest dark pattern. Only ship with caps and one-tap off.
- *Data:* needs a push subscription table and the daily cron (feasible: one daily run; time-of-day is coarse). Neon free tier is fine. I'm not certain about Vercel Hobby cron delivery precision; verify before committing.
- *Effort:* L. *AI:* no. **Defer** until after the top 6.

---

## 4. Top 6, in build order

Chosen for impact per effort, and because they fix the two complaints directly. Order matters: 1 and 2 create the data/visuals that 3-6 reuse.

**1. Process-metric trends and Today scorecard (T2 + T4 + T3).**
- New `GET /progress/trends`: last 10 vs previous 10 analysed games for blunders/game, hung pieces/game, % clock used, avg s/move, opening errors/game; plus since-start counters.
- Today shows 3 tiles with arrows and sparklines, the since-start strip, and the weekly goal ring.
- Pure SQL on existing tables; no AI. Needs a "not enough games yet" state (under 6 analysed games: show how many more).
- Success: a user who improved on a process metric but not rating sees it on the first screen.

**2. One "Next step" hero card + welcome-back mode (T1 + X1).**
- First not-done plan item becomes a big card with time estimate and one button; everything else under "More".
- If last activity is over 7 days: 3-card restart session, friendly copy, no overdue count.
- Client-only plus an optional `minutes` field on plan items.
- Success: sessions started per visit rises; the first screen asks for one decision.

**3. Own-mistakes daily session with spaced repetition (R1) plus tag-aware templates (A4 part).**
- "Fix 5 of your mistakes": own-blunder puzzles due by SRS; after each, show best line and a tag-specific habit question; reschedule.
- Due-count badge on Train and Today. Improve `explainTemplate` per tag so the no-key text is useful.
- Uses existing puzzles/SRS tables and endpoints; the work is the session UI and the templates.
- Success: SRS items completed per week (today: 5 in total).

**4. Weakness before/after tracker (P1).**
- Append weakness metrics to a `weakness_history` table on each profile recompute; show each weakness with "was / now / target for band" and an Improving/Holding/Worse label.
- Badge when a metric crosses the band benchmark. This is the "proof" that the training works.
- Success: each weakness card shows a direction, not just a score.

**5. Coach's note on Today (A1) with template fallback.**
- Weekly cached card: top weakness + 2 numbers from trends + one concrete behaviour + one action button. Add `weekly_focus` to `grounded.ts` using the existing validator; templates keyed by weakness key give the full card without a key.
- Make the AI visible: a small "Coach's note" label and "written by your AI key" vs "built from your stats" source tag.
- Success: AI appears on the first screen every week; no-key users see the same card.

**6. Coach chat chips and action buttons (A2).**
- 4 suggested questions from the user's data; replies may end with chips chosen from a fixed id list (validated server-side-free in the browser) that deep-link to drills/puzzles/review.
- Success: coach conversations end in a started activity instead of text only.

Then: P3 weekly streak, P5 weekly recap, I2 time-vs-blunder insight, O1 instant stats.

---

## 5. Anti-patterns to avoid

**Dark patterns / harmful motivation**
- Daily streaks with loss-aversion banners ("You'll lose your 12-day streak!"), red countdowns, guilt copy. Use weekly, forgiving, quiet progress. Always allow rest days.
- Leagues and public leaderboards. They reward volume over improvement, and with 400-900 players they sort by who plays most. Compare only to your past self.
- Confetti and XP for trivial actions (rewarding opening the app). Reward outcomes and effort that matter (completed mistake cards, a goal met).
- Fake urgency, "limited time" offers, hidden unsubscribe, notification spam. If push is added: opt-in, hard cap, one-tap off.
- Rating-only success framing. Shows noise and punishes bad weeks.
- Shaming metrics ("you blundered 31 times"). Frame as "pattern to fix", show benchmarks kindly.
- Gamifying engine strength or "perfect game" accuracy, which pushes players to study the engine instead of thinking.

**Breaking our constraints**
- Any server-side LLM call, or sending the user's key to the BFF/API/logs. Weekly summaries and chips must run in the browser.
- Engine analysis on the server (Hobby 5 minute cap, no always-on). All Stockfish stays in browser WASM.
- AI-invented chess facts (moves, evaluations, tactics names). The model gets facts and numbers; output is validated against them; unknown moves/numbers cause template fallback.
- Features that are useless without a key. Each AI idea above has a template version that still looks complete.
- Heavy cron or polling work (only a daily cron). Trend and streak numbers are computed on request with cheap SQL.
- Copying chess.com labels, art, sounds, brand words ("Brilliant", "Great find", their icon style). Name our own move labels.
- Putting username or personal data in outside requests (web searches, analytics, third-party fonts/scripts).
- Adding new tracking or ad SDKs. Use no analytics, or local-only counters.
- Over-building: new abstractions for these ideas. Most are SQL aggregates plus small client components (keep files under about 200 lines).

**Product traps**
- Too many items on Today. One next step, the rest folded.
- Long generated lessons nobody reads. Prefer 5-minute interactive cards on the user's own mistakes.
- Showing weakness scores that always read 100% (this user's top three all score 1.0 in the DB; the score saturates and stops being informative). Show metric vs benchmark and the trend instead of a score that is capped.

## Small bugs and oddities found (worth a ticket)
- A goal can show `7/5 done` (progress not clamped for display).
- Two profile rows with different data for one user (snapshots); confirm which one `/insights` reads.
- Analysed games: 212 vs the spec's "latest 100 deep"; fine if background analysis explains it, but the Today/Insights copy says "N analysed games" without distinguishing deep and background.
- `/insights` returns 404 `not_ready` before first analysis, which blocks an instant-stats first run (O1).
- `lib/ai/coach.ts`: no template fallback for chat by design; the coach page shows nothing useful without a key (A2 fallback fixes this).
