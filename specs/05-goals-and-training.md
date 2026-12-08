# 05 — Ladder, goals, daily plan, puzzles, drill, scenarios, openings, lessons

## Rating ladder (`goals/`)
- The rating used is `users.game_rating` for `primary_time_class`.
- Target = `(floor(rating/100) + 1) * 100`. For 488 that is 500, so the rungs shown are 500, 600, …,
  2000, then every 100 after that.
- A `ladder` row is created on the first goals refresh. When the synced rating reaches ≥ target, move
  the target up 100 and record the `started_at` of the new rung.
  `GET /v1/ladder` returns the rungs (passed/current/next), the current rating and the days on this rung.

## Weekly goals (`refresh_goals` job; weeks start Monday 00:00 UTC)
- If the user has no goals for the current week:
  - mark last week's active goals `expired`;
  - pick goals: **one habit goal for each of the top 2 weakness keys**, plus `puzzles_solved`, plus
    `review_losses`, plus one of `scenarios_passed` / `lessons_completed` (alternate weeks).
    That makes 4–5 goals.
- Titles come from templates. No LLM.

| kind | params | progress measured from | default target | weakness key |
|---|---|---|---|---|
| `no_hung_piece_games` | `{before_move:15}` | games this week with no `hung_piece` tag at fullmove ≤ 15 | 5 | piece_safety |
| `clock_use_games` | `{min_seconds_used: 240}` | games this week where the user used ≥ 240 s (10-min base; scale to 40% of base) | 5 | time_use |
| `no_early_resign` | `{min_move:40}` | games this week not resigned before move 40 | 5 | resigning |
| `low_blunder_games` | `{max_blunders:1}` | analysed games this week with ≤ 1 blunder | 4 | tactics_vision |
| `repertoire_games` | `{plies:6}` | games whose first 6 plies (both sides) stay in the repertoire; an opponent leaving the book first still counts | 5 | opening |
| `convert_wins` | `{}` | wins this week among games that reached ≥ +3 | 2 | conversion |
| `puzzles_solved` | `{themes?:[…]}` | puzzle attempts solved this week | 50 | — |
| `review_losses` | `{}` | losses this week with `reviewed_at` set | 3 | — |
| `scenarios_passed` | `{}` | scenario runs passed this week | 3 | — |
| `lessons_completed` | `{}` | lessons completed this week | 2 | — |

- `transfer` maps to `no_hung_piece_games` (the habit the 1316-vs-488 gap needs).
- Progress is recomputed on `GET /v1/goals` (cheap SQL) and stored. `status='done'` when
  progress ≥ target.

## Daily plan (`GET /v1/plan/today`, computed per request, no table)
```json
{"items":[
 {"kind":"puzzles","title":"Solve 10 puzzles","done":3,"target":10,"href":"/puzzles"},
 {"kind":"lesson","title":"Piece safety: the 3-question check","lesson_id":"400-piece-safety","done":0,"target":1,"href":"/lessons/400-piece-safety"},
 {"kind":"scenario","title":"Don't resign this: game vs X, move 26","scenario_id":"…","done":0,"target":1,"href":"/scenarios/…"},
 {"kind":"review","title":"Review your loss vs Y","game_id":"…","done":0,"target":1,"href":"/review/…"},
 {"kind":"play","title":"Play 2 rapid games — use at least 4 minutes","done":1,"target":2,"href":"https://www.chess.com/play/online"},
 {"kind":"tutorial","title":"Lichess Practice: Piece checkmates","url":"…","done":0,"target":1}
]}
```
"Done" counts today's activity (UTC): solved attempts, lesson completed, scenario runs passed, losses
reviewed, games synced today. The `play` item updates after the next sync. The page has a "Sync now"
button.

## Puzzles (`puzzles/`)
- **Lichess import (`bin/import_puzzles`):**
  - `curl -sL https://database.lichess.org/lichess_db_puzzle.csv.zst | zstd -dc | import_puzzles`
  - Keep rows with 400 ≤ Rating ≤ 2400, Popularity ≥ 80, NbPlays ≥ 300. Band cap: at most
    `IMPORT_PER_BAND` (default 5000) rows per 100-point band (20 bands, so ~100k rows). Stop reading
    once every band is full. `IMPORT_MAX` (default 300k) is only a hard ceiling. COPY into
    `puzzles` with `source='lichess'`, `has_setup=true`, `themes` split on spaces.
  - E2E uses `e2e/fixtures/puzzles.csv` (200 rows).
- **Own-blunder puzzles** (after analysis):
  - Source: every `move_analysis` row labelled blunder or mistake with `win_before - win_after ≥ 15`,
    a best move that is not a quiet-equal move (`win` after best ≥ `win_before - 3`), and
    `win_before ≥ 30`.
  - Puzzle: `fen = fen_before`, `moves = [best_uci] + pv_uci[1..3]` (user, reply, user; trimmed to an
    odd length), `has_setup=false`.
  - Rating = `game_rating + 300`, capped to 400..2400. Themes come from the tags: hung_piece →
    `hangingPiece`, missed_mate → `mate`, missed_tactic → `tactic`, opening_error → `opening`.
  - Id = `own-{game_id}-{ply}`.
- **Solving rules:**
  - Lichess puzzles: the client auto-plays `moves[0]`; the user must play `moves[1]`, `moves[3]`, …;
    the server's reply moves are `moves[2]`, ….
  - Own puzzles: the user plays `moves[0]`, `moves[2]`, ….
  - A user move that is a different checkmating move on the final step counts as correct (check on the
    client with chess.js `isCheckmate`).
- **Selection (`GET /v1/puzzles/next?n=10` and `/batch?n=50`):**
  1. due `srs_items(kind='puzzle')`, up to n/2;
  2. own puzzles not yet attempted, up to 30%;
  3. Lichess puzzles with `themes && weakness.themes` and rating within ±150 of `puzzle_rating`,
     random sample via `tablesample system` or `order by random()` on a pre-filtered range;
  4. fill the rest with any Lichess puzzle in range.
  - Exclude puzzles attempted in the last 30 days, except due SRS items.
  - Optional `theme` query param overrides the weakness themes.
- **Rating:** Elo, K=32, expected = `1/(1+10^((pr - ur)/400))`. A solve with no mistakes counts as a
  win, anything else as a loss. Store before/after in the attempt.
- **SRS (shared by puzzles, opening lines and drill), SM-2-lite:**
  - fail → `interval=1d`, `ease=max(1.3, ease-0.2)`, `reps=0`;
  - pass → `interval = reps==0 ? 1 : reps==1 ? 3 : interval*ease`, `reps+=1`;
  - `due_at = now + interval`;
  - pass with `interval > 60d` → delete the item (learned).
  - Every failed puzzle is inserted as an SRS item.

## Safety-check drill (`puzzles/drill.rs`)
- **Positions:** user moves tagged `hung_piece` or `opening_error` blunders, using `fen_before` (the
  position after the opponent's previous move).
- **Step 1, multiple choice:** "What does your opponent's last move threaten?"
  - Build the options server-side with shakmaty:
    - correct: each user piece that is attacked and either undefended or attacked by a lower-value
      piece ("Your knight on c3 is attacked by the pawn on d4"), or "a mate threat" if the opponent
      has a mate-in-1 in the null-move position (skip if that's too costly; then "nothing big");
    - distractors: 2–3 other user pieces that are attacked but defended, or not attacked.
  - If nothing qualifies, the correct option is "Nothing big — find your best move".
- **Step 2:** the user plays a move. It passes if the engine (depth 10, cached) gives it a win% drop
  < 10 compared with the best move.
- Passed when both steps are right. SRS kind `drill`.

## Game scenarios (`scenarios/`)
- **Extraction** after analysis of the latest 100 (≤ 30 per user, newest first):
  - `dont_resign`: `early_resign` games → final position, objective `hold`;
  - `convert`: `failed_conversion` → `fen_before` at `detail.ply`, objective `convert`;
  - `opening_trap`: `opening_error` blunders → `fen_before` of the blunder, objective `survive`;
  - `missed_win`: `missed_tactic`/`missed_mate` → `fen_before`, objective `win`.
- **Run:**
  - `POST /v1/scenarios/{id}/runs` creates a run with `engine_skill = clamp((ladder.target - 500)/100, 0, 20)`.
  - `POST /v1/scenario-runs/{id}/move {uci}`:
    - validate legality;
    - apply the move;
    - if the game is not over, the engine plays `play(fen, skill, 300ms)`;
    - return `{fen, engine_uci, engine_san, moves_left, status}`.
  - Ends after 12 user moves, or at mate or stalemate.
  - Final eval at depth 12 (user's view). Pass if:
    - hold: cp ≥ −150 or a draw;
    - convert: cp ≥ 300 or mate for the user;
    - survive: cp ≥ −100;
    - win: cp ≥ 200 or mate for the user.
  - Then create a `scenario_debrief` (spec 03).

## Openings (`openings/`, data in `data/repertoire.json`)
```json
{"bands":{"400-1000":{"white":[["e4","e5","Nf3","Nc6","Bc4","Bc5","c3","Nf6","d3"], …],
                      "black_vs_e4":[["e4","e5","Nf3","Nc6","Bc4","Nf6"], …],
                      "black_vs_d4":[["d4","d5","c4","e6","Nc3","Nf6"], …],
                      "black_vs_other":[["c4","e5"],["Nf3","d5"]]},
          "1000-1600":{…},"1600+":{…}}}
```
- Lines are SAN from the start position. W3-A writes about 8–12 lines per band. A unit test checks that
  every line is legal.
- **Drill:**
  - `GET /v1/openings/drill` returns the next due line (SRS kind `opening_line`, id = `band:side:index`)
    or a new line.
  - The client plays the opponent's moves; the user must play their side's moves.
  - `POST /v1/openings/drill/{line_id} {passed}`.
- **Deviation:** for each of the last 100 games, walk the user's moves through the repertoire tree for
  their colour (choose the vs-e4/d4/other tree by the first white move). Report the first ply where the
  user's move leaves every line while the opponent's moves still match:
  `GET /v1/openings/deviations` → `[{game_id, ply, played_san, expected_san[]}]`.

## Lessons and tutorials (`lessons/`, data in `data/lesson-topics.json`)
```json
[{"id":"400-piece-safety","band":"400-600","title":"Piece safety: the 3-question check",
  "theme":"piece_safety","objectives":["Ask what the last move attacks","…"],
  "tutorials":[{"title":"Lichess Learn: basics","url":"https://lichess.org/learn","kind":"interactive"},
               {"title":"YouTube: hanging pieces explained","url":"https://www.youtube.com/results?search_query=chess+stop+hanging+pieces+beginner","kind":"video-search"}]}]
```
- 4–6 topics per band, 400-600 through 1800-2000, plus 2000+ (≈40 topics). W3-B writes this file.
- **Tutorial URLs are limited to** `https://lichess.org/learn`, `https://lichess.org/practice`,
  `https://lichess.org/training/themes`, `https://lichess.org/training/<theme>` (theme names from the
  puzzle DB), and YouTube **search** URLs. Never invent specific video or study URLs.
- **Recommendation order:** topics in the user's band whose `theme` matches a weakness key in `top`,
  then the remaining band topics, then the next band.
- Lesson content is generated and validated per spec 03.
  `POST /v1/lessons/{id}/complete {quiz_score}`.
