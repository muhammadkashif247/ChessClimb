# API contract (Rust `/v1/*`; the BFF mirrors it as `/api/*`)

Conventions:
- JSON, `snake_case`. Times are RFC 3339 UTC.
- Errors: `{"error":{"code":"snake_code","message":"human text"}}`.
- 🔒 = needs `Authorization: Bearer <token>` (the BFF adds it from the cookie).
- Every request except `/healthz` and `/v1/cron/daily` also carries `X-Api-Secret` (spec 09); missing or wrong → 401 `bad_secret` when the secret is configured.
- No AI key ever appears in any request to this API or the BFF (spec 09).
- Lists use `?page=1&per_page=20` and return `{items, page, per_page, total}`.

`apps/web/lib/types.ts` mirrors these shapes exactly. Change both in the same task, or neither.

## Auth and account
| Method | Path | Body → Response |
|---|---|---|
| POST | `/auth/start` | `{username}` → `{verification_id, code, username, expires_at}`; 404 `unknown_user` |
| POST | `/auth/verify` | `{verification_id}` → `{token, user: User}`; 400 `code_not_found`, 410 `expired` |
| POST | `/auth/logout` 🔒 | → 204 |
| POST | `/auth/device-code` 🔒 | → `{code}` (`code` = `XXXX-XXXX`, 8 chars from `A-Z` and `2-9` without I and O; valid 10 minutes, single use, stored as sha256 of the normalised code) |
| POST | `/auth/device-code/redeem` | `{code}` → `{token, user: User}` (same as verify; the code is normalised: case, dashes and spaces ignored); 400 `invalid_device_code` for unknown, expired or used codes; shares the verify rate limit (429 `rate_limited`) |
| GET | `/me` 🔒 | → `User` |
| DELETE | `/me` 🔒 | → 204 (deletes everything) |

Sessions slide: a session with less than 15 days left is extended to 30 days when it is used (throttled to about once per 15 days per session). The session row decides sign-out; the web cookie lasts 365 days.

`User = {id, username, avatar_url, game_rating, primary_time_class, puzzle_rating, last_synced_at, sync_state: {status:'idle'|'syncing'|'done'|'error', months_done, months_total, games_total}}`

## Sync and analysis
| Method | Path | Response |
|---|---|---|
| POST | `/sync/step` 🔒 | `{start?: bool}` → `{sync_state, done: bool, busy: bool}` (newest month first; stores months until `SYNC_STEP_BUDGET_MS` is spent, at least one; spec 09, 15) |
| GET | `/sync/status` 🔒 | `{sync_state, analysis: {done, total}}` (`total` ≤ 100) |
| GET | `/analysis/queue?n=3` 🔒 | `{items:[{game_id, start_fen, moves_uci, ply_count, nodes, opp_username, end_time}], deep_remaining}` (only the latest 100 chess games are offered) |
| POST | `/analysis/{game_id}` 🔒 | `{evals: Eval[]}` (length `ply_count + 1`) → `{status:'done', refreshed: bool}`; 400 `bad_evals`, 404 `not_found` |

`Eval = {best_uci: string, cp: number\|null, mate: number\|null, pv_uci: string[]}`: raw UCI score from the side to move's view (best_uci may be `""` for terminal positions).

## Insights
| Method | Path | Response |
|---|---|---|
| GET | `/insights` 🔒 | `{all_games: AllGames, weakness: Weakness, computed_at}` (shapes in spec 02); 404 `not_ready` before the first analysis |
| GET | `/insights/deep` 🔒 | `{phases: {opening, middlegame, endgame}, hours: Hour[24]}`. `PhaseStats = {moves, accuracy, mistakes, blunders}`: the user's moves from `move_analysis`; endgame when `fen_before` has at most 6 Q/R/B/N, else opening before ply 24, else middlegame; `accuracy` is the mean per-move accuracy (1 dp); `mistakes` and `blunders` are per game with a move in the phase (1 dp). A phase with no moves is `{moves: 0, accuracy: null, mistakes: null, blunders: null}`. `Hour = {hour: 0..23 (UTC), games, win, loss, draw}` from `rules = 'chess'` games. Always 200 (spec 13 §7) |

## Games and review
| Method | Path | Response |
|---|---|---|
| GET | `/games?filter=all\|losses\|analysed` 🔒 | page of `GameSummary = {id, url, end_time, time_class, color, result, my_result_code, my_rating, opp_username, opp_rating, opening, ply_count, analysis_status, tags: string[], accuracy: number \| null, mistakes, blunders, reviewed: bool}`. `accuracy` is the plain mean over the user's `move_analysis` rows of `clamp(103.1668·e^(−0.04354·(win_before − win_after)) − 3.1669, 0, 100)` (same as the review page), null when the game has no rows; `mistakes`/`blunders` count those rows by label (0 when none); `reviewed` = `reviewed_at is not null` (spec 17) |
| GET | `/games/{id}/moves` 🔒 | `LiveGame = {id, url, color, result, end_time, white: {username, rating}, black: {username, rating}, moves_uci, clocks}`. Fetched live from the game's chess.com monthly archive (the month of `end_time`, UTC; no conditional headers), matched by `chesscom_uuid` then `url`. `color` is the user's colour, `result` the stored `games.result`, `moves_uci` every ply, `clocks` the seconds left after each ply (both sides; `[]` unless every ply has a clock). Stores nothing except setting `games.reviewed_at` (once, when the moves are served). Only `rules = 'chess'` games (other rules: 404). `Cache-Control: private, max-age=3600`. 404 `not_found` when the game is not the user's or is not in its archive; 429 `rate_limited` past 20 a minute per client IP; 502 `chesscom_unavailable` when chess.com fails after retries, with `error.url` = the game's chess.com url |


## Ladder, goals, plan
| Method | Path | Response |
|---|---|---|
| GET | `/ladder` 🔒 | `{time_class, rating, target, start_rating, started_at, rungs:[{rating, state:'passed'\|'current'\|'next'}]}` (passed + current + the next 15) |
| GET | `/goals` 🔒 | `{week_start, goals:[{id, kind, title, progress, target, status}]}` |
| GET | `/plan/today` 🔒 | `{items: PlanItem[]}` (spec 05; item 1 reviews the newest unreviewed chess game, spec 16 §2.5; `PlanItem.reason?: string` is set on the lesson item when it was chosen by the top habit) |
| GET | `/habits` 🔒 | `{items:[{tag, games, recent, prior, practice}]}`: top 3 game tags by games in the newest 100; `recent` = share (0–1) of the newest 20 games, `prior` = share (0–1) of games 21–100 (0 when there are none); `practice` is a web path (spec 16 §2.4) |
| GET | `/progress` 🔒 | `{analysed_games, trends, streak, xp, since_start, mistakes_due, last_active_at}` (spec 11). Goal `progress` in `/goals` is clamped to `target`. |

## Puzzles and drill
| Method | Path | Body → Response |
|---|---|---|
| GET | `/puzzles/next?n=10&theme=&source=own\|library` 🔒 (`source` defaults to `own`: the user's own puzzles, due first, then never tried by common theme, newest game first; `theme` filters own puzzles strictly (no fallback; an empty list is valid, spec 16 §1.1). `library`: Lichess only, due first, then near the rating on weakness themes; `theme` is a Lichess theme name, e.g. `fork`, `mateIn1`; spec 14 §1. Other values → 400 `bad_source`) | `{items: Puzzle[], puzzle_rating}` |
| GET | `/puzzles/batch?n=50&source=own\|library` 🔒 (`source` defaults to `own`) | same, for offline |
| GET | `/puzzles/themes?source=own` 🔒 | `{items:[{theme, count}]}`: the user's own puzzle themes in the newest-100 window, most common first (spec 16 §1.1) |
| GET | `/puzzles/rush` 🔒 | `{items: Puzzle[]}`: 40 Lichess puzzles, one per rating band climbing from about 600 to 2400. Records nothing (spec 13 §3) |
| POST | `/puzzles/{id}/attempt` 🔒 | `{solved, ms}` → `{puzzle_rating, delta}` |
| POST | `/puzzles/attempts/bulk` 🔒 | `{items:[{puzzle_id, solved, ms, at}]}` → `{puzzle_rating}` |
| GET | `/drill/next` 🔒 | `{id, fen, orientation, last_move_uci, question, options:[{id, text}], origin: {game_id, opp_username, end_time, move_no}}`; 404 `none` |
| POST | `/drill/{id}/answer` 🔒 | `{option_id, move_uci, move_ok}` (`move_ok` computed by the browser engine; server checks `move_uci` is legal) → `{threat_correct, move_ok, correct_option_id, best_san, passed}` |

`Puzzle = {id, source:'lichess'|'own', fen, moves: string[], has_setup, rating, themes, game_url?, origin: PuzzleOrigin|null}`. `PuzzleOrigin = {game_id, opp_username, end_time, color, move_no, played_san, best_san, cp_before, cp_after, mate_before, mate_after, kind:'win'|'save', tags: string[]}` for own puzzles (`move_no = ply/2+1`; `kind` is `win` when `cp_before >= 150` or `mate_before > 0`), `null` for library. Own puzzles have one user move (spec 16 §1.1).

## Endgames
| Method | Path | Body → Response |
|---|---|---|
| GET | `/endgames` 🔒 | `{items: Endgame[]}`: the user's endgame mistakes (labelled mistake or blunder, `win_before >= 35`) in their newest 100 standard games, newest game first, at most 30 (spec 14 §2) |

`Endgame = {id: "{game_id}-{ply}", game_id, ply, fen, color, goal: 'win'|'draw', played_san, best_san, end_time, opp_username}`. `goal` is `win` when `win_before >= 65`, else `draw`. `fen` is the position before the move.

## Scenarios
| Method | Path | Body → Response |
|---|---|---|
| GET | `/scenarios` 🔒 | `{groups:[{theme, title, items:[{id, game_id, opp_username, end_time, result, move_number, objective, start_cp, best_status:'none'\|'passed'\|'failed'}]}]}` |
| POST | `/scenarios/{id}/runs` 🔒 | → `{run_id, fen, orientation, objective, moves_left:12, engine_skill, start_cp}` |
| POST | `/scenario-runs/{id}/finish` 🔒 | `{moves_uci: string[], final_cp: number\|null, final_mate: number\|null}` (both sides' moves from the run's FEN, user first, ≤ 12 user moves; final eval from the user's view) → `{status:'passed'\|'failed', final_cp, debrief_facts: {theme, objective, start_cp, final_cp, final_mate, user_moves_san, engine_moves_san, result}}`; 400 `illegal_move`, 409 `not_active` |

The browser plays the opponent with its engine (Skill Level `engine_skill`, 300 ms) and writes the debrief from `debrief_facts` (AI with the user's key, else template).

## Openings
| Method | Path | Body → Response |
|---|---|---|
| GET | `/openings/mine` 🔒 | `{openings:[{name, color, games, win, loss, draw}], mistakes:[{id, game_id, ply, fen, color, opening, played_san, best_san, best_uci, label, count}]}` (spec 14 §3: the newest 100 chess games; mistakes are moves before ply 24 labelled mistake or blunder, grouped by position and move) |

## Lessons
| Method | Path | Body → Response |
|---|---|---|
| GET | `/lessons` 🔒 | `{band, items:[{id, band, title, theme, recommended, completed, generated, tutorials}]}` |
| GET | `/lessons/{id}` 🔒 | `{id, topic:{title, band, theme, objectives}, tutorials, content: LessonContent\|null}` (`content` is the user's own generated lesson, null until generated) |
| PUT | `/lessons/{id}` 🔒 | `{content: LessonContent, model}` → 204; 400 `bad_lesson` (spec 09 checks) |
| POST | `/lessons/{id}/complete` 🔒 | `{quiz_score}` (number of quiz items answered correctly) → 204 |

`LessonContent = {title, summary, sections, quiz}`.

Lesson detail shapes:
- `sections: [{heading, body_md, fen?}]`
- `quiz: [{fen, prompt, solution_uci: string[], explanation}]`

The user's first move must equal `solution_uci[0]`.

## Coach
| Method | Path | Body → Response |
|---|---|---|
| GET | `/coach/context` 🔒 | `{band, rating, target, weakness_top:[{key, score, evidence}], goals:[{title, progress, target, status}], recent_games:[{result, opening, tags}], worst_moves:[{game_id, opp_username, end_time, move_no, played_san, best_san, win_before, win_after, tags}], opening_mistakes:[{opening, color, played_san, best_san, count}]}` (last 5 games; `worst_moves`: the 8 largest win drops among mistakes and blunders in the newest 20 games; `opening_mistakes`: top 5 of `/openings/mine`; spec 16 §1.5). Chat history and AI calls live in the browser (spec 09). |

All `ply` values are 0-based indexes into `moves_uci`. All `*_cp` values are centipawns from the user's view.

## Health
`GET /healthz` → `{ok:true, db:true}` (no auth, no secret).

## Cron
`GET /v1/cron/daily` with `Authorization: Bearer $CRON_SECRET` (sent by Vercel Cron) → `{ok:true}`; otherwise 401. Prunes expired sessions, verifications and old `auth_attempts`.
