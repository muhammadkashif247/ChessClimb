# 02 — Engine, analysis, all-games stats, weakness profile

> **Superseded in part by [09-vercel-byok.md](09-vercel-byok.md)**: engine pool, jobs, server LLM calls, quotas and VM deploy are replaced by the browser engine, browser-driven sync/analysis and BYOK AI. Where this file and spec 09 disagree, spec 09 wins.

## Stockfish driver (`engine/`)
- Spawn `STOCKFISH_PATH` with `tokio::process`. Send `uci` and wait for `uciok`. Set
  `setoption name Threads value 1` and `setoption name Hash value 64`, then `isready`/`readyok`.
- API (≈100 lines, written by us, no UCI crate):
  - `analyse(fen, depth) -> Eval { best_uci, cp: Option<i32>, mate: Option<i32>, pv_uci: Vec<String> }`
    - Scores are from the **side to move's** point of view.
    - Read the last `info depth N … score cp|mate … pv …` line before `bestmove`.
  - `play(fen, skill: 0..=20, movetime_ms) -> best_uci`: set `Skill Level` before `go movetime`.
- Pool: `ENGINE_POOL_SIZE` processes behind an async semaphore and channel. If a process dies,
  respawn it and retry once.
- Cache: `engine_cache` keyed by `(fen_key, depth)`, where `fen_key` is the FEN without the last two
  fields. Check it before calling the engine and insert after. A deeper cached entry can serve a
  shallower request.

## Win probability and labels
- `win(cp) = 50 + 50 * (2 / (1 + exp(-0.00368208 * cp)) - 1)` (Lichess formula).
  Mate > 0 → 100, mate < 0 → 0.
- For each **user move** at ply `p`:
  - `before` = eval of the position before the move (mover's view).
  - `after` = the negation of the eval of the position after the move (that position has the
    opponent to move).
  - `drop = win_before - win_after`.
  - Label: `drop >= 15` → blunder; `>= 10` → mistake; `>= 5` → inaccuracy;
    `played == best` → best; otherwise good.
- Evaluate **every position** in the game once (positions `0..=ply_count`), in order, sending
  `ucinewgame` per game. This covers both before/after evals and the opponent's evals for tags.

## Tags (`game_tags`)
Material values: P=1, N=3, B=3, R=5, Q=9.

| Tag | Rule |
|---|---|
| `hung_piece` (ply) | User move is a blunder, **and** the engine's best reply at `p+1` captures a user piece of value V ≥ 3 on square s, **and** after that capture either s is not attacked by any user piece, or the capturing piece's value < V. Use shakmaty `attacks`/`attackers`. |
| `missed_mate` (ply) | `mate_before > 0` and the user move does not keep a mate (`mate_after` is null or ≤ 0). |
| `missed_tactic` (ply) | Not `missed_mate`, `win_before - win_after ≥ 15`, `best_uci` is a capture or check, and `win_before ≥ 60`. |
| `opening_error` (ply) | Label is mistake or blunder and fullmove ≤ 15. |
| `fast_blunder` (ply) | Label is blunder and `time_spent < 5` s. |
| `early_resign` (-1) | Game lost with `my_result_code == 'resigned'` and the eval (user's view) of the final position is ≥ −200 cp (not mate against). |
| `failed_conversion` (-1) | Some user position had `cp_before ≥ 300` or `mate_before > 0`, and the result is not a win. `detail = {ply, cp}` gives the first such ply. |
| `unused_clock_loss` (-1) | Game lost and the user's last clock is ≥ 50% of the base time. |
| `early_loss` (-1) | Game lost with `ply_count ≤ 40` (move 20). |

## Analysis jobs
- `analyze_latest {user_id}`:
  - The analysis window is the latest `WINDOW` (100) games with `rules='chess'` by `end_time`
    (`analysis/pending.rs`).
  - Analyse those with `analysis_status in ('none','queued','failed')` at `ANALYSIS_DEPTH`.
  - When done:
    - mark them `done`,
    - recompute the **weakness profile**,
    - create own-blunder puzzles and scenarios (spec 05),
    - enqueue `refresh_goals`.
- Older games are never analysed. At the end of a sync round, a game still at `none` becomes `skipped` when
  it is outside the window (`sync/refresh.rs`), and `skipped` games are never queued again.
- **Prune (daily cron, `cron.rs`):** for each user's games outside the window, `moves_uci`, `my_clocks` and
  `my_times` become null and their `move_analysis` rows are deleted. Game rows and `game_tags` stay, and
  pending games there become `skipped`. Own puzzles, scenarios and the profile are already extracted, so they
  are kept.
- After each incremental sync, new games join the window. Re-run `analyze_latest`; it is idempotent because
  finished games are skipped.

## All-games stats (`stats/`, no engine; stored as `profiles.all_games`)
Computed over **all** games with `rules='chess'`:
```json
{
  "games_total": 972,
  "by_time_class": {"rapid": {"games":824,"win":385,"loss":384,"draw":39,"current":488,"best":620}},
  "rating_history": {"rapid": [{"t":"2023-01-24","r":941}, …]},
  "openings": [{"name":"Scandinavian Defense","color":"black","games":20,"win":8,"loss":10,"draw":2}],
  "by_color": {"white":{"win":0,"loss":0,"draw":0},"black":{…}},
  "loss_methods": {"resigned":178,"checkmated":166,"timeout":15,"abandoned":29},
  "resign_move_median": 26,
  "loss_clock_left_median_s": 306,
  "after_loss_10min": {"games":10,"win_rate":0.6},
  "games_per_day": {"avg":2.3,"max":12}
}
```
- `rating_history`: one point per day (the last game of the day).
- `best` is the max after the first 20 games (skips the provisional rating).
- Keep the top 15 openings by game count.

## Weakness profile (stored as `profiles.weakness`)
Built from the analysed latest-100 games of the **primary time class** (fall back to all analysed).
```json
{
  "games": 100, "band": "400-600", "rating": 488, "puzzle_rating": 1316,
  "metrics": {
    "blunders_per_game": 2.1, "mistakes_per_game": 1.4, "hung_pieces_per_game": 0.9,
    "early_loss_pct": 0.32, "opening_errors_per_game": 0.8, "fast_blunder_share": 0.4,
    "early_resign_count": 12, "conversion_rate": 0.55, "unused_clock_loss_pct": 0.5,
    "avg_seconds_per_move": 10.3, "puzzle_gap": 828
  },
  "top": [
    {"key":"piece_safety","score":0.92,"evidence":"0.9 hung pieces per game; 32% of losses end by move 20"},
    {"key":"time_use","score":0.80,"evidence":"50% of losses with ≥5 min unused; 10 s per move"},
    {"key":"resigning","score":0.61,"evidence":"12 resignations in positions that weren't lost"}
  ],
  "themes": ["hangingPiece","fork","pin","mateIn1","mateIn2"]
}
```
- **Weakness keys and their metrics:**
  - `piece_safety`: hung_pieces_per_game, early_loss_pct
  - `time_use`: unused_clock_loss_pct, avg_seconds_per_move, fast_blunder_share
  - `resigning`: early_resign_count
  - `conversion`: conversion_rate
  - `opening`: opening_errors_per_game
  - `tactics_vision`: missed_tactic and missed_mate per game
  - `transfer`: puzzle_gap
- **Score:** compare each metric with `data/band-benchmarks.json` for the user's band. Score is
  `clamp((value - good) / (bad - good), 0, 1)`; for metrics where higher is better (conversion,
  seconds per move), use the inverse. The key's score is the max of its metrics' scores. `top` is the
  top 3 with score > 0.3.
- **Themes:** the union of mapped Lichess themes for the top keys:
  - piece_safety → `hangingPiece, trappedPiece`
  - tactics_vision → `fork, pin, skewer, discoveredAttack, mateIn1, mateIn2`
  - conversion → `advantage, crushing, endgame`
  - opening → `opening`
  - transfer and time_use → `hangingPiece, mateIn1`
- **Band:** `floor(rating/200)*200` to +200, with the lowest band `400-600`. Above 2000 → `2000+`.

## `data/band-benchmarks.json` (W2-A writes it; numbers are rough coaching targets)
For each band, `{metric: {good, bad}}`. For example, 400-600: hung_pieces_per_game good 0.3 bad 1.2;
blunders_per_game good 1.0 bad 3.0. Each band up is tighter.
