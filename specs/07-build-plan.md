# 07 — Build plan: agent team, waves, tasks

## Roles (hard rule, also in CLAUDE.md)
| Role | Who | Does | Never |
|---|---|---|---|
| Planner / lead | **Opus**, the main session only | specs, contract, task briefs, starting agents, merging, running checks, final browser check | write feature code; run as a subagent |
| Coder | **Haiku** subagents (`model: "haiku"`) | all code, config, data and fixtures for one task | touch files outside its task's owned paths; change the contract alone |
| Reviewer / tester | **Sonnet** subagents (`model: "sonnet"`) | review a wave against the specs, write extra tests, run every test suite, E2E | write feature code (it reports, and Haiku fixes) |

## Task brief template (Opus → Haiku)
```
Task <ID>: <title>
Read first: CLAUDE.md, specs/<files>, specs/api-contract.md (sections …)
You own (create/edit only these): <paths>
Do not touch: everything else. If the contract seems wrong, stop and report — do not change it.
Build: <bullets from the spec>
Done when: <acceptance bullets>; `<test command>` passes; no file > ~200 lines; no TODO stubs left.
Report: files changed, commands run with results, anything unclear.
```

## Wave protocol
1. Opus starts up to 3 Haiku tasks in parallel (one message, owned paths don't overlap).
2. When all of them return, Opus runs the wave's test commands.
3. Opus starts one Sonnet review:
   - inputs: the diff of the wave, the specs and the acceptance list;
   - output: a findings list (severity, file:line, fix) plus test results.
4. Opus starts Haiku fixers for the findings, grouped by owned paths.
5. Sonnet re-runs the tests. The wave is green, so commit `wave N: …`, and move on.

## W1: foundations
| ID | Owns | Build | Done when |
|---|---|---|---|
| W1-A | `apps/api/**` (except `src/bin/import_puzzles.rs`), `apps/api/Dockerfile` | Cargo crate; config; state; error; db pool + `migrations/0001_init.sql` exactly as spec 01; jobs (claim, workers, recovery, scheduler); `chesscom/` client; `auth/` (start/verify/logout/me/delete, governor); `sync/` (full + incremental, PGN → row, clocks, openings); `stats/` (all-games stats, spec 02); routes `/healthz`, `/v1/auth/*`, `/v1/me`, `/v1/sync`, `/v1/sync/status`, `/v1/insights` (all_games only, weakness `null` until W2); Dockerfile builds Stockfish from source | `cargo test` green including an integration test: wiremock chess.com → start/verify → sync_full stores games, a second sync gets 304s |
| W1-B | `apps/web/**` | Next 15 app; Tailwind; layout with bottom nav + sidebar; `middleware.ts`; `lib/api.ts`, `lib/types.ts` (the **whole** contract), BFF proxy + auth routes; pages `/`, `/login`, `/verify`, `/onboarding`, `/me`, placeholder pages for every other route ("Coming in W2/W3"); `Board.tsx`, `lib/chess.ts`; PWA manifest, icons route, `sw.js`, `/offline`; Dockerfile (standalone) | `pnpm build` + `pnpm test` green; Lighthouse installability passes locally |
| W1-C | `e2e/**`, `apps/api/src/bin/import_puzzles.rs`, `docker-compose.yml`, `.env.example`, `.gitignore` | mock-chesscom, mock-llm, fixtures (`e2e_player`, `e2e_other`, puzzles.csv 200 rows), `build-fixtures.mjs`, Playwright config + `auth.spec` + `sync.spec` + `pwa.spec`; puzzle importer bin | mocks unit-checked with `node --test`; importer imports fixture CSV in an integration test |

## W2: analysis and goals
| ID | Owns | Build | Done when |
|---|---|---|---|
| W2-A | `apps/api/src/{engine,analysis}/**`, `apps/api/tests/engine.rs`, `data/band-benchmarks.json` | Stockfish driver + pool + cache; analyse job (latest 100, fairness, background); labels; all tags; weakness profile with benchmarks; `/v1/insights` weakness; `/v1/games`, `/v1/games/{id}` | unit tests for every tag rule with hand-made FENs; engine test green with local stockfish |
| W2-B | `apps/api/src/goals/**`, `apps/api/src/routes/{ladder,goals,plan}.rs` | ladder; weekly goals catalogue + refresh job + progress SQL; daily plan (items whose features arrive in W3 are left out until then, behind `if feature_ready`, no stubs) | unit tests: target(488)=500, rung moves up, goal pick for a given weakness profile, week boundaries |
| W2-C | `apps/web/app/(app)/{today,ladder,insights,games,review}/**`, `apps/web/components/{MoveList,ProgressBar,Sparkline,GoalCard,WeaknessCard}.tsx` | pages per spec 04, against `lib/types.ts`; review page without the Explain button (W3) | `pnpm build` + `pnpm test` green |

Routes file conflicts: W2-A and W2-B each add their own `routes/*.rs` file. Opus merges the
`routes/mod.rs` mount lines after the wave (a two-line change).

## W3: training
| ID | Owns | Build | Done when |
|---|---|---|---|
| W3-A | `apps/api/src/{puzzles,scenarios,openings}/**` + their route files, `data/repertoire.json` | puzzles (selection, attempts, bulk, Elo, SRS, own-blunder creation), drill, scenarios (extraction, runs, scoring), openings (repertoire, drill, deviations), test-only time-travel endpoint | unit tests: SRS, Elo, own-puzzle construction, drill options from a FEN, scenario pass rules, repertoire legality, deviation walk |
| W3-B | `apps/api/src/{llm,coach,lessons}/**` + their route files, `data/lesson-topics.json` | LLM client (chain, breaker, budget, cache), explain + template + SAN validation, scenario debrief, lessons (generation job, engine validation, CLI `generate-lessons`), coach chat with limits | unit tests: SAN validator, budget, fallback order (wiremock 429 → next), lesson validation drops a bad quiz |
| W3-C | `apps/web/app/(app)/{puzzles,drill,scenarios,openings,lessons,coach}/**`, Explain button in review, `components/{PuzzleTrainer,ChatBox}.tsx`, `lib/offline.ts` | pages per spec 04 + offline puzzle queue | `pnpm build` + `pnpm test` green |

After W3, Opus wires the remaining daily-plan items (W2-B's feature flags) as a small Haiku task (W3-D).

## W4: end to end
- **Sonnet E2E:** write the remaining journeys (spec 06, 4–15) and run them on both projects.
- **Haiku fixers:** one per failing area. Sonnet re-runs.
- **Sonnet final review:** security (auth on every route, user scoping in every query, no keys
  client-side), performance (indexes used by puzzle selection, N+1), spec coverage checklist.
- **Opus:** a real-account check in the browser with `kashifrb` (spec 00 acceptance).

## W5: deploy
- Haiku writes `deploy/**` per spec 08. Sonnet does a security review.
- The user creates the accounts. Opus deploys after the user says go.

## Commit points
At the end of each green wave: `git add -A && git commit -m "wave N: <summary>"`, with the attribution
trailer. Never commit `.env`.
