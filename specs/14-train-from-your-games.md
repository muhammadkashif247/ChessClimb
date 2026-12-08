# 14 · Train only from your own games

ChessClimb is a coach. Every training item comes from **Stockfish's analysis of the user's newest 100
chess.com games** (spec 02 window). The AI only explains engine facts (spec 03). Nothing in "your
training" is random or graded easy/hard: it is the user's own level because it came from their games.

Generic material (the Lichess puzzle library, Puzzle rush, board vision, play the computer, the analysis
board) stays, but in a separate, clearly labelled **Extra practice** area that never mixes with the
user's training.

This spec supersedes the band repertoire (spec 05 openings section, `data/repertoire.json`) and
spec 13 §2 (textbook endgames).

## 1. Puzzles split
**API.** `GET /puzzles/next` and `GET /puzzles/batch` take `source=own|library`, and the default is `own`.
- **`own`:**
  - Due own puzzles come first, then own puzzles not yet attempted from the newest 100 games, ordered by how common their theme is among the user's mistakes (most common first), newest game first within a theme. Already-scheduled (SRS) own puzzles stay due whatever the game's age.
  - Lichess puzzles are never included.
  - `theme=` filters the own puzzles by their themes. If nothing matches, it returns all own puzzles.
- **`library`:**
  - Lichess puzzles only, near the user's puzzle rating, on the weakness themes, then on any theme (the existing selection, without the own part).
  - Due library puzzles are included first, as today.
- Attempts on either source update the puzzle rating as today.
- The Today plan's "Solve N puzzles" item counts only attempts on own puzzles and is left out when the user has no own puzzles.

**Web pages:**
- **`/puzzles`, titled "Your puzzles":**
  - Subtitle: "Every puzzle is a position from your own games where Stockfish found a better move."
  - Shows `source=own` only, and the offline batch is own puzzles too.
  - Empty state: "No puzzles yet. Sync and let your games be analysed; each mistake becomes a puzzle."
  - No link to Puzzle rush.
- **New `/practice`, titled "Puzzle practice":**
  - Subtitle: "Extra puzzles from other players' games, picked for your weak themes and rating. Not from your games."
  - Uses `PuzzleTrainer` with `source=library`.
  - Links to `/puzzles/rush`.
- **`/puzzles/rush`:** unchanged. It says "Puzzles from other players' games" under the title.

## 2. Endgames from your games (replaces the textbook list)
**API:** `GET /v1/endgames` (AuthUser) returns `{items: Endgame[]}`.
- **Source rows:** the user's `move_analysis` rows in the newest 100 games that are:
  - endgame moves (the spec 13 §7 rule: at most 6 queens, rooks, bishops and knights in `fen_before`; reuse `stats/deep.rs`);
  - labelled `mistake` or `blunder`;
  - from positions where the user stood at `win_before >= 35`.
- **The goal:** `win` when `win_before >= 65`, otherwise `draw`.
- **The response:**
  - Newest game first, at most 30 items.
  - Each item: `Endgame = {id, game_id, ply, fen, color, goal, played_san, best_san, end_time, opp_username}`.
  - `id` = `"{game_id}-{ply}"`, `fen` = `fen_before`, and `color` is the user's colour.
- **Scoping and storage:** scoped by `user_id`; nothing is stored.
- **Tests:** a Rust test covers the filter, the goal rule and isolation between users.

**Web:**
- **`/endgames`:** the list comes from the API. Each item shows the goal, "You played {played_san}", the opponent and the date, and a ✓ once done. Done ids are kept in `cc:endgames:done`.
- **Empty state:** "No endgame mistakes in your last 100 games. Nice."
- **`/endgames/[id]`:** the existing endgame player starting from `fen`, with the same win and draw pass rules as spec 13 §2.
  - There is no tip text. Instead, "Show the engine's move" reveals `best_san`.
  - It loads the item by fetching `/endgames` and finding the id; an unknown id gets a "not found" card.
- **Removed:** `lib/endgames.ts`, its test, and the textbook positions.

## 3. Openings from your games (replaces the band repertoire)
**API:** `GET /v1/openings/mine` (AuthUser) returns:
```json
{
  "openings": [{"name": "Scandinavian Defense", "color": "black", "games": 12, "win": 4, "loss": 7, "draw": 1}],
  "mistakes": [{"id": "uuid-14", "game_id": "uuid", "ply": 14, "fen": "...", "color": "black",
                "opening": "Scandinavian Defense", "played_san": "Qd8", "best_san": "Qa5",
                "best_uci": "d5a5", "label": "mistake", "count": 3}]
}
```
- **`openings`:** the user's newest 100 `rules='chess'` games, grouped by `games.opening` and colour, at most 10, most games first.
- **`mistakes`:** user moves with `ply < 24` labelled `mistake` or `blunder` in those games.
  - Grouped by `(fen_before without the move counters, played_uci)`.
  - `count` is how many games repeated the same wrong move in the same position. The representative row is the newest.
  - At most 20, ordered by count descending, then newest.
  - `id` = `"{game_id}-{ply}"`.
- **Removed:** `GET /openings/repertoire`, `GET /openings/drill`, `POST /openings/drill/{line_id}`, `GET /openings/deviations`, `openings/repertoire.rs`, `drill.rs`, `deviation.rs`, `data/repertoire.json`, and their tests, contract rows and allowlist entries.
- Keep the `srs_items` rows of kind `opening_line` that already exist; nothing reads them now.

**Web, `/openings`, titled "Your openings":**
1. **"What you play":** a table of the openings with games and W/L/D.
2. **"Where you go wrong":** the `mistakes` list, each row showing "{opening}: you played {played_san} ({count}× in your games)".
3. **"Drill these positions":** steps through the `mistakes`.
   - The board is at `fen`, from the user's side, with "Find a better move than {played_san}".
   - Grading uses `lib/review/retry.ts` `gradeRetry`: correct when the move is `best_uci`, or when the engine says the user's win% is no more than 5 points below the position's win% (evaluate `fen` once for `win_before`).
   - "Show the answer" reveals `best_san`. The end shows `x of n found`.
   - Nothing is posted to the API.
- **Empty states:** "No opening mistakes found in your last 100 games." and "Sync games to see your openings."

**Goals:**
- Replace the weekly goal kind `repertoire_games` ("stay in your repertoire") with `clean_opening_games`: "Play {target} games with no opening mistakes". The target is 5.
  - A game counts when it has no user move with `ply < 24` labelled `mistake` or `blunder`.
  - Count only games with `moves_uci is not null`, as the other analysis goals do.
- The `opening` weakness key always maps to it. `repertoire_ready` goes away.
- Migration `0009_clean_opening_goal.sql`: `update goals set kind='clean_opening_games', title='Play 5 games with no opening mistakes' where kind='repertoire_games'`. Check the table and column names in the goals code. Progress is recomputed as for any goal.

## 4. Train page
Two sections on `/train`, keeping the existing "Fix 5 of your mistakes" hero:
- **"From your games":**
  - Your puzzles: `/puzzles`
  - Game scenarios: `/scenarios`
  - Your endgames: `/endgames`
  - Your openings: `/openings`
  - Safety drill: `/drill`
- **"Extra practice (not from your games)":**
  - Puzzle practice: `/practice`
  - Puzzle rush: `/puzzles/rush`
  - Board vision: `/vision`
  - Play the computer: `/play`

## Tests
- **Rust:** `source` own versus library selection (own never returns Lichess, library never returns own); the endgames route; the openings route (grouping, counts, isolation); the new goal kind's progress; the migration.
- **Web unit:** the endgame list and player loading by id; the openings drill grading wiring; the train sections.
- **E2E:** update `openings.spec`, `puzzles.spec` and `practice.spec` for the new pages, plus:
  - `/practice` shows a library puzzle;
  - `/puzzles` shows only own puzzles or the empty state;
  - `/endgames` shows the list or its empty state;
  - `/openings` shows "What you play".
