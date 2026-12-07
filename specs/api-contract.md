# API contract (Rust `/v1/*`; the BFF mirrors it as `/api/*`)

Conventions:
- JSON, `snake_case`. Times are RFC 3339 UTC.
- Errors: `{"error":{"code":"snake_code","message":"human text"}}`.
- 🔒 = needs `Authorization: Bearer <token>` (the BFF adds it from the cookie).
- Lists use `?page=1&per_page=20` and return `{items, page, per_page, total}`.

`apps/web/lib/types.ts` mirrors these shapes exactly. Change both in the same task, or neither.

## Auth and account
| Method | Path | Body → Response |
|---|---|---|
| POST | `/auth/start` | `{username}` → `{verification_id, code, username, expires_at}`; 404 `unknown_user` |
| POST | `/auth/verify` | `{verification_id}` → `{token, user: User}`; 400 `code_not_found`, 410 `expired` |
| POST | `/auth/logout` 🔒 | → 204 |
| GET | `/me` 🔒 | → `User` |
| DELETE | `/me` 🔒 | → 204 (deletes everything) |

`User = {id, username, avatar_url, game_rating, primary_time_class, puzzle_rating, last_synced_at, sync_state: {status:'idle'|'syncing'|'done'|'error', months_done, months_total, games_total}}`

## Sync and analysis
| Method | Path | Response |
|---|---|---|
| POST | `/sync` 🔒 | 202 `{queued:true}` |
| GET | `/sync/status` 🔒 | `{sync_state, analysis: {done, total, background_remaining}}` (`total` ≤ 100) |

## Insights
| Method | Path | Response |
|---|---|---|
| GET | `/insights` 🔒 | `{all_games: AllGames, weakness: Weakness, computed_at}` (shapes in spec 02); 404 `not_ready` before the first analysis |

## Games and review
| Method | Path | Response |
|---|---|---|
| GET | `/games?filter=all\|losses\|analysed` 🔒 | page of `GameSummary = {id, url, end_time, time_class, color, result, my_result_code, my_rating, opp_username, opp_rating, opening, ply_count, analysis_status, tags: string[]}` |
| GET | `/games/{id}` 🔒 | `GameDetail = GameSummary + {moves_uci, moves_san, start_fen, my_clocks, analysis: MoveAnalysis[]}`; also sets `reviewed_at` |
| POST | `/games/{id}/explain/{ply}` 🔒 | `{explanation: {summary, what_went_wrong, better_idea, habit_tip}, source:'ai'\|'template'}` |

`MoveAnalysis = {ply, played_san, best_san, pv_san, cp_before, mate_before, cp_after, mate_after, win_before, win_after, label, time_spent}`

## Ladder, goals, plan
| Method | Path | Response |
|---|---|---|
| GET | `/ladder` 🔒 | `{time_class, rating, target, start_rating, started_at, rungs:[{rating, state:'passed'\|'current'\|'next'}]}` (passed + current + the next 15) |
| GET | `/goals` 🔒 | `{week_start, goals:[{id, kind, title, progress, target, status}]}` |
| GET | `/plan/today` 🔒 | `{items: PlanItem[]}` (spec 05) |

## Puzzles and drill
| Method | Path | Body → Response |
|---|---|---|
| GET | `/puzzles/next?n=10&theme=` 🔒 (`theme` is a Lichess puzzle theme name, e.g. `fork`, `mateIn1`, `hangingPiece`) | `{items: Puzzle[], puzzle_rating}` |
| GET | `/puzzles/batch?n=50` 🔒 | same, for offline |
| POST | `/puzzles/{id}/attempt` 🔒 | `{solved, ms}` → `{puzzle_rating, delta}` |
| POST | `/puzzles/attempts/bulk` 🔒 | `{items:[{puzzle_id, solved, ms, at}]}` → `{puzzle_rating}` |
| GET | `/drill/next` 🔒 | `{id, fen, orientation, last_move_uci, question, options:[{id, text}]}`; 404 `none` |
| POST | `/drill/{id}/answer` 🔒 | `{option_id, move_uci}` → `{threat_correct, move_ok, correct_option_id, best_san, passed}` |

`Puzzle = {id, source:'lichess'|'own', fen, moves: string[], has_setup, rating, themes, game_url?}`

## Scenarios
| Method | Path | Body → Response |
|---|---|---|
| GET | `/scenarios` 🔒 | `{groups:[{theme, title, items:[{id, game_id, opp_username, move_number, objective, start_cp, best_status:'none'\|'passed'\|'failed'}]}]}` |
| POST | `/scenarios/{id}/runs` 🔒 | → `{run_id, fen, orientation, objective, moves_left:12, engine_skill}` |
| POST | `/scenario-runs/{id}/move` 🔒 | `{uci}` → `{fen, engine_uci?, engine_san?, moves_left, status:'active'\|'passed'\|'failed', final_cp?, debrief?: {verdict, key_moment, tip}}`; 400 `illegal_move` |

## Openings
| Method | Path | Body → Response |
|---|---|---|
| GET | `/openings/repertoire` 🔒 | `{band, white: string[][], black_vs_e4, black_vs_d4, black_vs_other}` |
| GET | `/openings/drill` 🔒 | `{line_id, side:'white'\|'black', moves_san: string[]}` (`line_id` = `band:side:index`, e.g. `400-1000:white:3`) |
| POST | `/openings/drill/{line_id}` 🔒 | `{passed}` → `{next_due_at}` |
| GET | `/openings/deviations` 🔒 | `{items:[{game_id, end_time, color, ply, played_san, expected_san: string[]}]}` |

## Lessons
| Method | Path | Body → Response |
|---|---|---|
| GET | `/lessons` 🔒 | `{band, items:[{id, band, title, theme, recommended, completed, tutorials}]}` |
| GET | `/lessons/{id}` 🔒 | 200 `{id, title, summary, sections, quiz, tutorials}` or 202 `{status:'generating'}` |
| POST | `/lessons/{id}/complete` 🔒 | `{quiz_score}` (number of quiz items answered correctly) → 204 |

Lesson detail shapes:
- `sections: [{heading, body_md, fen?}]`
- `quiz: [{fen, prompt, solution_uci: string[], explanation}]`

The user's first move must equal `solution_uci[0]`.

## Coach
| Method | Path | Body → Response |
|---|---|---|
| GET | `/coach/messages` 🔒 | `{items:[{role:'user'\|'assistant', content, created_at}], remaining_today}` (oldest first, last 50) |
| POST | `/coach/messages` 🔒 | `{content, fen?}` → `{reply, remaining_today}`; 429 `coach_limit`, 503 `coach_unavailable` |

All `ply` values are 0-based indexes into `moves_uci`. All `*_cp` values are centipawns from the user's view.

## Health
`GET /healthz` → `{ok:true, db:true, engine:true}` (no auth, used by Docker and Caddy).
