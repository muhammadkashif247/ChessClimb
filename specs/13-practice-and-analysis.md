# 13 · Practice and deeper analysis

Eight features that help players improve on their own. Same rules as the other specs:
- **Stockfish supplies every chess fact**, and it runs in the browser (spec 09). The AI only adds wording (spec 03).
- **No chess.com art, sounds, labels or feature names.** Use our own words, colours and the existing `Board`.
- **Storage stays light.** Personal bests and finished games go in `localStorage` (prefix `cc:`) only. There are two new
  read-only API routes and no new tables.
- Reuse, don't rebuild:
  - `components/Board.tsx`, `lib/chess.ts`, `lib/engine/engine.ts` (`getEngine()`), `components/train-engine.ts`;
  - `lib/review/*` (`score.ts`, `run-review.ts`, `plies.ts`);
  - `components/ExplainCard.tsx`, `components/SourceNote.tsx`, `lib/format.ts`.

## 1. Play the computer (`/play`)
**Setup card:**
- Strength: 400, 800, 1200, 1600, 2000, 2400. The default is the nearest to the user's rating; fall back to 800.
- Colour: white, black or random.
- Takebacks: on or off.

**Strength table** (`lib/play/strength.ts`), passed to `getEngine().play(fen, {skill, movetime})`:

| Strength | skill | movetime (ms) |
|---|---|---|
| 400 | 0 | 50 |
| 800 | 3 | 100 |
| 1200 | 6 | 200 |
| 1600 | 10 | 300 |
| 2000 | 15 | 500 |
| 2400 | 20 | 800 |

Mark it `ponytail: approximate strengths; calibrate from real results`. Show it as "about 1200", never as a rating.

**During the game:**
- Board, the move list (SAN), and the status: your move, thinking, or the result.
- **Buttons:**
  - Takeback: when enabled, undoes the user's last move and the reply.
  - Hint: one `evaluate(fen, {nodes: 80000})` call, shown as an arrow; the game records that a hint was used.
  - Resign.
  - New game.
- **Ending:** the game ends on checkmate, stalemate, the 50-move rule, threefold repetition, insufficient material (chess.js `isGameOver`) or resign.
- **Saving:** the game is saved after every move in `localStorage` `cc:play:current`, as `{strength, color, takebacks, moves_uci, hints, started_at, resigned?}`, so a reload resumes it, and a resigned game stays resigned.

**End screen:**
- The result.
- **Review this game:** stores the finished game in `cc:play:last` as a `LiveGame` (plus `started_at`) and opens `/play/review`. The `LiveGame` fields:
  - `id: 'local:' + started_at` (unique per game, so per-move AI caches never mix games), `url: ''`;
  - `white`/`black` username "You" or "Computer (about N)", rating null;
  - `end_time` is now (ISO), `clocks: []`;
  - `result` is `1-0`, `0-1` or `1/2-1/2`.
- **Play again.**

**`/play/review`:**
- Reads `cc:play:last` and runs the same live review as `/review/[id]`, minus the fetch.
- Refactor `run-review.ts`: `runReview(gameId)` fetches the game, then calls a new exported `analyseGame(game, cacheKey, opts)`.
- `/play/review` calls `analyseGame(game, 'local:' + started_at, …)` through a small hook next to `useLiveReview`.
- With nothing stored, it shows "No finished game yet" and a link to `/play`.

## 2. Endgame practice
**Replaced by spec 14 §2:** endgames now come from the user's own games. The text below is kept for the play loop and pass rules.

(`/endgames`)
A static list in `lib/endgames.ts`: 12 positions, each `{id, title, fen, goal: 'win'|'draw', tip}`. The user always moves first.
- **Win (6):**
  - K+Q v K;
  - K+R v K;
  - K+2B v K;
  - K+P v K with the king in front of the pawn;
  - Lucena (rook and pawn);
  - K+Q v K+R.
- **Draw (6):**
  - K v K+P, defending in front of the pawn;
  - Philidor;
  - K+R v K+R+P (a rook-pawn draw);
  - K+B v K+P where the bishop covers the queening square;
  - opposition in a king-and-pawn ending;
  - the lone king against K+B+rook-pawn where the bishop is the wrong colour for the queening corner (a fortress): `k7/8/8/P7/1K1B4/8/8/8 b - - 0 1`.

Every FEN must be legal. A test plays each FEN with chess.js and checks it is not already over.

**List page:** shows every endgame with its goal and a ✓ once done (`localStorage` `cc:endgames:done`, an id array).

**`/endgames/[id]`:**
- The user plays against `play(fen, {skill: 20, movetime: 400})`.
- **Win goal:** passed on checkmate by the user. Failed on a draw, on losing, or after 50 user moves.
- **Draw goal:** passed on any draw, or after 30 user moves without losing. Failed on being checkmated.
- **Buttons:** Restart, Show the tip.
- **The play loop:** shares code with `/play`. Extract it into one hook, `lib/play/useEngineGame.ts`, used by both.

## 3. Timed puzzle rush (`/puzzles/rush`)
**API:** `GET /v1/puzzles/rush` returns `{items: Puzzle[]}`.
- 40 Lichess puzzles, `source = 'lichess'` and `user_id is null`.
- Item `i` is drawn at random from ratings `[600 + 45*i, 645 + 45*i)`, so the run climbs from about 600 to about 2400.
- Skip a step whose band is empty.
- Uses one SQL statement: `generate_series` with a lateral subquery ordered by `random()` with `limit 1`.
- Requires AuthUser.
- Records no attempts and does not change the puzzle rating.

**Web:**
- **Mode picker:** 3 minutes or 5 minutes.
- **Run:**
  - the clock counts down;
  - each puzzle is played like the normal trainer (setup move first, then the user's moves, and the opponent's replies come from the puzzle line);
  - a wrong move counts as a strike and moves on to the next puzzle;
  - 3 strikes or time up ends the run.
- **Scoring:**
  - The score is the number of puzzles solved.
  - The best score per mode is kept in `cc:rush:best:3` and `cc:rush:best:5`.
  - The end screen shows the score, the best score, and the puzzles the user missed, each with a link to its position on `/analysis?fen=`.
- **Reuse:** the puzzle-move logic in `components/useTrainer.ts`. If it is too coupled to the trainer, extract a pure helper and test it.

## 4. Board vision trainer (`/vision`)
- **Rounds:** each round is 30 seconds.
- **Mode "Find the square":** the board shows no pieces and a square name such as "e4" is shown above it. Clicking the right square scores a point; a wrong click flashes red.
- **Mode "Name the square":**
  - One random square is highlighted on the empty board (the `Board` `lastMove` set to the square twice).
  - A labelled text box, "Square name", is autofocused with `autoComplete="off"`. The user types a guess such as "e4" and presses Enter.
  - The guess is trimmed and case-insensitive. Right: +1 and a new square. Wrong: the same "Not that square" message.
  - Board clicks do nothing in this mode. The box is the only input, so the trainer works from the keyboard.
- **Mode toggle:** "Find the square" or "Name the square", chosen on the setup card. "Find the square" is the default.
- **Board side:** play as White, play as Black, or random each round.
- **Settings:** a toggle hides the coordinates on the board.
- **Best score:** kept per mode and side in `cc:vision:best:{find|name}:{white|black}`. The old `cc:vision:best:{white|black}` key is still read as the find-mode best.
- **Pure logic:** `lib/vision.ts` (square pick, side choice, name check, keys, best storage), with tests.
- **Board support:** add an optional `onSquareClick(square)` prop and a `showCoordinates` prop to `Board.tsx`. Keep the existing behaviour when they are not given.

## 5. Retry your mistakes (review)
- **When it appears:** a "Retry your mistakes" button in `/review/[id]` and `/play/review`, shown once the analysis is complete and the user has at least one move labelled mistake or blunder.
- **Retry mode:**
  - It steps through those moves in order. For each one, the board is set to `fens[move.ply]`, facing the user's side and with the user to move.
  - The prompt reads "Find a better move than {played}".
  - **Grading:**
    - Correct when the move equals the engine's best move.
    - Also correct when `evaluate(after, {nodes: 80000})` leaves the user's win% no more than 5 points below `win_before` (a better result is always correct).
    - Otherwise it is wrong: "Not quite. Try again", plus a "Show the answer" button that shows `best_san` and its line.
  - **Next** moves on. The end shows `x of n found`.
- **Where it lives:** pure grading in `lib/review/retry.ts`, with a test. The UI goes in `review/[id]/RetryMistakes.tsx`, which the play review also uses.

## 6. Analysis board (`/analysis`)
- **Inputs:**
  - The URL `?fen=` sets the start position.
  - A text box loads a FEN or a PGN (chess.js) and shows "That is not a valid FEN or PGN" when neither parses.
  - A Reset button returns to the start position.
- **Moving freely:** any legal move extends the line. Back and Forward step through the line, and a move made in the middle cuts off the rest of the line.
- **Engine panel:**
  - Settings: depth 10 to 22 (default 16), and 1, 2 or 3 lines (default 2).
  - Each line shows its score from White's view (`+1.2`, `#3`) and its first 8 moves in SAN.
  - The engine starts again whenever the position changes; stale results are ignored.
  - The settings persist in `cc:analysis:settings`.
- **Engine changes:**
  - Add `Engine.analyse(fen, {depth, multipv}) → Line[]`, where `Line = {multipv, cp, mate, pv_uci}`.
  - Add `parseMultiPv(lines)` in `uci.ts`: it keeps the last scored info line for each `multipv` index.
  - The search sends `setoption name MultiPV value N` and `go depth D`, then resets MultiPV to 1 before the next `evaluate` or `play`, the same way `skillLowered` works.
  - Tests go in `uci.test.ts` and `engine.test.ts`.
- **Links in:**
  - "Open in analysis board" on the review page, for the current position.
  - The rush end screen.

## 7. Deeper insights (`/insights`)
**API:** `GET /v1/insights/deep` (AuthUser, scoped by `user_id`) returns:
```json
{
  "phases": {
    "opening":    {"moves": 812, "accuracy": 71.4, "mistakes": 0.6, "blunders": 0.4},
    "middlegame": {"moves": 1430, "accuracy": 63.0, "mistakes": 1.1, "blunders": 1.2},
    "endgame":    {"moves": 301, "accuracy": 58.2, "mistakes": 0.3, "blunders": 0.5}
  },
  "hours": [{"hour": 0, "games": 3, "win": 1, "loss": 2, "draw": 0}]
}
```
- **`phases`** is computed from `move_analysis` joined to the user's games, using only the user's moves.
  - A move is in the **endgame** when `fen_before` has at most 6 queens, rooks, bishops and knights in total, counting both sides.
  - Otherwise it is in the **opening** when `ply < 24`.
  - Otherwise it is in the **middlegame**.
  - `accuracy` is the mean of the per-move accuracy formula, ported from `apps/web/lib/review/score.ts` `moveAccuracy` (from `win_before` and `win_after`, 1 decimal place). If the Rust side already has the formula, reuse it.
  - `mistakes` and `blunders` are per game: the count divided by the number of games with at least one move in that phase, to 1 decimal place.
  - A phase with no moves returns `moves: 0` with the other fields `null`.
- **`hours`** always has 24 entries, `hour` 0 to 23 in UTC, built from `games.end_time` over all of the user's `rules='chess'` games.
- 200 with zeros or nulls when there is no data, never 404.
- Rust tests cover the phase classification and the hour buckets.

**Web: an "Under the hood" section on `/insights`:**
- Three phase tiles: accuracy, mistakes and blunders per game. The weakest phase is marked "Work on this".
- Results by time class and by colour, from the existing `all_games.by_time_class` and `by_color`, if the page doesn't show them yet.
- Best and worst time of day:
  - shift the UTC hours to the browser's time zone (`ponytail: whole-hour shift; half-hour zones round`);
  - group them into 4 blocks: night 0–5, morning 6–11, afternoon 12–17, evening 18–23;
  - show the win rate of each block that has at least 5 games.

## 8. Coach walkthrough (review)
- **Mode:** a "Walk through the game" toggle in the review. It shows a one-sentence engine explanation under the board for the current move, and Play/Pause auto-advances every 2.5 seconds.
- **The sentence** comes from `lib/review/walkthrough.ts` `moveSentence(move)` (san = `move.played_san`), pure and tested, using `LiveMove` fields only:
  - best: "{san} is the engine's top choice."
  - good: "{san} keeps the balance."
  - inaccuracy, mistake or blunder: "{san} is a {label}: the win chance goes from {before}% to {after}%. Better was {best_san}."
  - Percentages are from the mover's view, rounded.
  - Both sides' moves get sentences.
- **AI wording:** the existing `ExplainCard` (the AI) stays in `EvalPanel` for the user's labelled moves. The walkthrough adds no new AI call.

## Navigation
- **`/train` cards:** Play the computer, Endgame practice, Puzzle rush, Board vision.
- **`/learn` card:** Analysis board.
- **`/puzzles`:** a link to Puzzle rush.
- Leave `NavBar.tsx` alone.
- **BFF allowlist:** add `GET /puzzles/rush` and `GET /insights/deep`.

## Tests
- **Unit tests:**
  - strength table;
  - endgame FEN legality;
  - `parseMultiPv`;
  - `analyse` resets MultiPV;
  - rush helper;
  - `retry.ts`;
  - `walkthrough.ts`;
  - hour shift and blocks;
  - Rust deep-insights and rush query.
- **E2E (spec 06 stack, mobile and desktop):** each new page loads, and in each flow the user can make one move or click:
  - `/play` against the engine reaches "thinking" and gets a reply;
  - `/analysis` shows engine lines;
  - `/vision` scores a point;
  - `/puzzles/rush` starts the clock;
  - `/endgames` opens an endgame;
  - `/insights` shows phase tiles;
  - the review shows the Retry and Walkthrough controls.
