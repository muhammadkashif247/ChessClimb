# 16: Trust, the improvement loop, motivation

**Why:**
- The training is built from the user's games, but the UI hides that.
- Puzzles are often ambiguous or don't win anything.
- The coach is generic.

**Sources:**
- `audits/2026-12-09-qa-ux-audit.md`, including the puzzle check: only 50 of 119 own puzzles are clean.
- `audits/2026-12-09-chesscom-comparison.md`.

Patterns are ours. Never copy chess.com names, art or copy.

## Phase 1: Trust

### 1.1 Puzzles that are fair (API, spec 05 amended)
- **One user move.** Own puzzles are a single user move (`LINE_PLIES = 1` in `puzzles/own_build.rs`). Migration `0010_puzzle_trust.sql` trims existing ones: `update puzzles set moves = moves[1:1] where source = 'own'`. The shallow second step was the main source of wrong answers.
- **Kind.** A puzzle is `win` when the best move keeps a clear edge for the user, and `save` otherwise: it only limits the damage.
  - `win`: `cp_before >= 150`, or `mate_before > 0`, from `move_analysis` (user's view).
  - `save`: everything else.
  - The kind is derived when read; it is not stored.
- **Rating:**
  - Own puzzles keep `rating = game_rating + 300`.
  - The user's `puzzle_rating` is no longer seeded from chess.com's tactics rating (`sync/refresh.rs`). It starts at `game_rating` when the user has no attempts.
  - Migration 0010 resets `users.puzzle_rating = coalesce(game_rating, 800)` for users with no rows in `puzzle_attempts`.
- **No fake weakness.** Remove the weakness key `transfer` (puzzle-vs-game gap) from `analysis/weakness` (metrics, score, bench, catalog mapping, tests).
- **Due count.** `/progress.mistakes_due` uses exactly the `select::own` predicate: own puzzles from the newest 100 chess games, SRS-due or never attempted.
- **Own themes, no silent fallback.**
  - New route: `GET /v1/puzzles/themes?source=own` returns `{items:[{theme, count}]}`, the user's own puzzle themes in the newest-100 window, most common first.
  - With `source=own`, `/puzzles/next` and `/batch` filter strictly by `theme`: no fallback to all puzzles; an empty list is a valid answer.

### 1.2 Where each puzzle came from (API and web)
- `Puzzle` gains `origin` for own puzzles (`null` for library):
  ```
  origin: {
    game_id, opp_username, end_time, color, move_no,   // move_no = ply/2 + 1
    played_san, best_san,
    cp_before, cp_after, mate_before, mate_after,
    kind: 'win' | 'save',
    tags: string[]   // game_tags at that ply
  }
  ```
- **Before solving**, the web shows a header: "Your game vs {opp} · {d Mon yyyy} · move {n}". Under it:
  - `win`: "You played {played_san} here. Find the stronger move."
  - `save`: "You played {played_san} here and it cost you. Find the move that holds."
- **After solving or failing:** "You played {played_san} ({eval change}). Best was {best_san}." It is followed by a link, "See it in your game", to `/review/{game_id}?ply={ply}`.
- **Puzzle rating line.** "Puzzle rating" becomes "This puzzle: {rating}".
- **The user's own puzzle rating** shows only on /me, labelled "Your puzzle score".

### 1.3 Accept every good move (web)
- When the user's move is not the stored one, the browser engine (`getEngine()`, about 200k nodes) evaluates both the position after the user's move and the stored move.
- The move passes as "also good" when it loses no more than 30 cp against the stored move, or when both lead to mate.
- While it checks, the board shows "Checking your move…". If the engine fails, the old rule applies.

### 1.4 Gentler hints from the solution (web, `lib/puzzle-hints.ts`)
- **Hint 1 (idea)** is derived from the solution move, never from the user's mistake tags:
  - mate in the line → "There is a checkmate."
  - otherwise, check → "Look for a check."
  - otherwise, capture → "Something can be taken."
  - otherwise, `save` → "Find the safest move."
  - otherwise → "Look for the move that changes the position most."
- **Hint 2** highlights the moving piece's square on the board. It shows no text naming the piece.
- **Hint 3** shows the move.
- **The AI hint band** comes from the user's game rating (`users.game_rating`), not the puzzle rating. Use the same band everywhere the puzzle trainer calls the AI.

### 1.5 A coach grounded in your moves (API, `coach/context.rs`; web, `lib/ai/coach.ts`)
`/coach/context` gains:
- **`worst_moves`:** the 8 largest win drops (`win_before - win_after`) among mistake and blunder rows in the newest 20 games. Each is `{game_id, opp_username, end_time, move_no, played_san, best_san, win_before, win_after, tags}`.
- **`opening_mistakes`:** the top 5 from `openings::mine`, as `{opening, color, played_san, best_san, count}`.

The context also keeps each weakness's `evidence` string. The prompt may cite those facts with game, opponent and move number, and may suggest `/review/{game_id}` as an action.

### 1.6 Correctness fixes
| Fix | Change |
|---|---|
| Duplicate goals | Migration `0011_goal_unique.sql` deletes duplicates (keep the lowest id per `(user_id, week_start, kind)`) and adds that unique index. Goal inserts use `on conflict do nothing`. |
| Weekly `puzzles_solved` goal | Counts own puzzles only: join `puzzles`, `source = 'own'`. |
| Opening cutoff | Use one cutoff everywhere: ply < 30, the same as the `opening_error` tag. This applies to `openings/mine.rs` and the `clean_opening_games` goal. |
| Analyser badge | Hidden when `deepRemaining === 0`, even if paused. |
| Game label | Shows the year when it isn't the current year: "18 Dec 2025". |
| Download line | "{games} games downloaded". The month count appears only while syncing ("month x of y"). |
| Coach replies | Rendered with `MarkdownLite`. |
| Review | Finished reviews are kept in `localStorage` (`cc:review:{id}`), last 30 games, oldest evicted. A first open shows a skeleton "Analysing this game on your device…" with a progress bar, never zero stats. |
| React #418 | Find the hydration mismatch (dates or locale formatting rendered on the server) and render those values on the client only. |

## Phase 2: The loop

### 2.1 Show why on the board (web)
- **Review:** on any user mistake or blunder, a "Show why" button plays the opponent's punishment. That is the PV of the position after the played move (`evals[ply+1].pv_uci`), up to 4 plies, one ply per step.
- **Puzzles:** after a failed puzzle, the same button uses the browser engine's PV after the wrong move.
- **Each step** draws an arrow and one generated sentence from move facts, never from an LLM:
  - "{Side} takes your {piece} on {sq}."
  - "{Side} moves the {piece} to {sq}, with check."
  - "Checkmate."
- **Controls:** back, forward, and "Got it" (returns to the position).
- **New pure module:** `lib/explain-line.ts`, with tests.

### 2.2 Retry, then practise it
- In review, a failed "Retry your mistakes" attempt posts a failed attempt to the matching own puzzle `own-{game_id}-{ply}` when it exists. This makes the puzzle due now.
- A 404 is ignored.

### 2.3 Review opens on a summary
- `/review/[id]` opens on a summary card: both accuracies, the user's label counts, and the 3 key moments, with one primary button, "Start review".
- Step mode then has one primary button: "Next". When the user has mistakes left, a second button, "Next mistake", jumps to their next mistake or blunder.
- The eval graph colours the user's mistakes (amber) and blunders (red) as dots that jump to that move.

### 2.4 Your top habits (API, web)
- **New route:** `GET /v1/habits` returns `{items:[{tag, games, recent, prior, practice}]}`.
  - Tags: `hung_piece, opening_error, fast_blunder, missed_tactic, missed_mate, failed_conversion, unused_clock_loss, early_resign`.
  - `games`: number of the newest 100 games with that tag.
  - `recent`: share of the newest 20 games with it. `prior`: share of games 21–100 with it.
  - Sorted by `games` descending, top 3 returned.
- **Practice links:**
  | Tag | Practice |
  |---|---|
  | `hung_piece` | `/drill` |
  | `opening_error` | `/openings` |
  | `missed_tactic`, `missed_mate` | `/puzzles?theme=tactic` or `mate` |
  | `failed_conversion` | `/scenarios` |
  | `fast_blunder`, `unused_clock_loss` | `/puzzles` |
  | `early_resign` | `/scenarios` |
- **Web:** a "Your top habits" card on Today and Insights. Each row shows "Hung a piece · 56 of your last 100 games", a trend line ("Fewer lately" / "More lately" / "Same", with a 5-point dead band) and a "Practise this" link.
- **Plain labels:** "Hung a piece", "Opening slip", "Blundered fast", "Missed a tactic", "Missed a mate", "Let a win slip", "Lost with time left", "Resigned too early".

### 2.5 Today leads with your last game and your top habit
- **Plan item 1** is "Review your last game vs {opp}": the newest game without a `reviewed_at`, whatever the result. It replaces "Review your loss".
- **The lesson item** picks the first uncompleted lesson whose topic matches the top habit, with the line "Because you {habit phrase} in {n} of your last 100 games". Without a match, it falls back to the current choice.
- **The puzzles item** says "From your games: {n} positions waiting".

## Phase 3: Motivation and depth

### 3.1 Every card shows its game (web, small API additions)
| Feature | Change |
|---|---|
| Scenarios list | Grouped by game: header "vs {opp} · {date} · {result}", rows "Move {n}: {objective}". `/scenarios` items gain `end_time` and `result`. |
| Endgames list | Grouped by game; each row shows move number and the eval it started from. |
| Openings "Where you go wrong" | Shows only mistakes with count ≥ 2, each with "in {n} games". If none, it says "No repeated opening mistakes in your last 100 games. Nice." with the single ones under a collapsed "One-offs". |
| Safety drill | `/drill/next` gains `origin: {game_id, opp_username, end_time, move_no}`. The drill shows "From your game vs {opp} · {date} · move {n}". |
| Opening names | Tidied for display: "Kings" → "King's", "Queens" → "Queen's", "Petrovs" → "Petrov's", "Alekhines" → "Alekhine's", "Owens" → "Owen's", "Philidors" → "Philidor's". Implemented in `lib/opening-name.ts`. |

### 3.2 Phase scores that lead to practice
Insights phase tiles each get a "Practise" link:
- opening → `/openings`;
- middlegame → `/puzzles`;
- endgame → `/endgames`.

### 3.3 Time flags in review
When the game has clocks, each user mistake or blunder in the move list or step panel shows "played in {s} s" when it was under 5 s. Tied to the `fast_blunder` habit.

### 3.4 Navigation and chrome
- **Tabs:** Today, Train, Insights, Learn, Me.
  - Puzzles moves under Train (Train already links Your puzzles).
  - The Insights tab also matches `/insights`, `/ladder` and `/games`.
  - Coach stays under Learn and also appears as a card on Today.
- **Install app:** shown only until dismissed (a "×" saved in `cc:install:dismissed`) or installed. Me always has an "Install app" row when installable.
- **Board coordinates:** larger and higher-contrast. A small "You play Black" note sits above the board when the orientation is black.
- **"Puzzle rush"** is renamed "Timed puzzles" in all UI copy. Routes stay.
- **AI settings:** the model list marks one "Recommended" model per provider: the current default.

### 3.5 Motivation
- **Streak:** counts any training action that day: a puzzle attempt, a review opened, a drill or a scenario run. Check `/progress.streak` and extend its source if needed.
- **Today** shows the top habit's trend ("Hung a piece: 31% of recent games, was 42%") next to the streak.

## Tests
- **API:**
  - migration 0010 trims moves and reseeds the rating; migration 0011 dedupes goals;
  - `origin` and `kind` on own puzzles;
  - strict theme filter; `/puzzles/themes`;
  - `mistakes_due` matches `own()`;
  - `transfer` gone;
  - coach context has `worst_moves`;
  - `/habits` counts and trend;
  - plan item 1 is the newest unreviewed game;
  - the drill has `origin`;
  - scenarios have `end_time` and `result`.
- **Web:**
  - hint idea from the solution;
  - the "also good" acceptance rule (pure function with fake evals);
  - `explain-line` sentences;
  - opening-name tidy;
  - habit trend text;
  - localStorage review cache with eviction;
  - badge hidden at 0;
  - label year;
  - nav tabs.
- **E2E:** update existing specs for the nav and copy changes, and add:
  - a puzzle shows the origin header;
  - review opens on the summary.
