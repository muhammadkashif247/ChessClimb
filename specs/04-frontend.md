# 04 — Next.js frontend, BFF, PWA

> **Superseded in part by [09-vercel-byok.md](09-vercel-byok.md)**: engine pool, jobs, server LLM calls, quotas and VM deploy are replaced by the browser engine, browser-driven sync/analysis and BYOK AI. Where this file and spec 09 disagree, spec 09 wins.

## Stack
Next.js 15 App Router, TypeScript `strict`, Tailwind CSS 4, `react-chessboard` 5, `chess.js` 1.4, pnpm.
`output: 'standalone'`. No UI kit and no state library: server components plus small client
components using `useState`. No chart library: use inline SVG sparklines and bars (≈40 lines each).

## Session and BFF
- Cookie `cc_session` (HttpOnly, Secure in prod, SameSite=Lax, 30 days). It holds the Rust session
  token.
- `lib/api.ts` (server-only):
  - `api<T>(path, init)` calls `${RUST_API_URL}/v1${path}` with `Authorization: Bearer <cookie>`;
  - a 401 redirects to `/login`;
  - every response type comes from `lib/types.ts`, which mirrors `specs/api-contract.md`.
- `app/api/[...path]/route.ts`: a generic proxy for client components (GET/POST/DELETE) that adds the
  Bearer header from the cookie. It allows only paths listed in the contract.
- `app/api/auth/verify/route.ts`: calls the Rust verify, sets the cookie, returns the user.
  `app/api/auth/logout/route.ts` clears it.
- `middleware.ts`: every route except `/`, `/login`, `/verify`, static files and `/manifest.webmanifest`
  needs the cookie; otherwise redirect to `/login`.

## Routes
| Route | Content |
|---|---|
| `/` | Landing: one sentence, a "Start with your chess.com username" button, the free/no-ads promise |
| `/login` | Username input → `/api/auth/start` → go to `/verify?vid=…` |
| `/verify` | Shows the code with a copy button and a link to `https://www.chess.com/settings/profile`, plus steps ("paste into Location → Save → press Verify"). Verify button. |
| `/onboarding` | Sync progress ("month X of Y, N games") polling `/api/sync/status` every 2 s, then analysis progress (`analysed/100`). Continue when status is done. |
| `/today` (home) | Rating + next rung progress bar, the daily plan checklist, the top weakness card |
| `/ladder` | Rungs to 2000+ (current one highlighted), this week's goals with progress bars |
| `/insights` | All-games stats: rating history line, openings table, loss methods, clock habits, weakness cards with evidence |
| `/games` | Paged list of synced games (result, opening, tags as chips), filter: losses / analysed |
| `/review/[id]` | **Live game review**, nothing stored on the server. The page fetches `GET /games/{id}/moves` through the BFF, then runs Stockfish in the browser over every position (about 80k nodes each, `lib/review/`). It uses the tab's shared engine, so its searches never overlap the background runner's, and it does not take the cross-tab `cc-analysis` lock, which the runner holds for its whole backlog. While it runs, a progress bar shows the count, and the board and move list already work. It shows: a win-chance graph (plain SVG, click to jump, current ply marked); accuracy and label counts for both players; three key-moment chips that jump to their ply; the board; the eval panel; and a move list with our labels for both sides (colour dot plus text). A flagged move (inaccuracy, mistake, blunder) on either side offers "Explain" → AI explanation card, built from the live facts (spec 03). Finished reviews are cached in `sessionStorage` per game, so a reload is instant. States: 404 → "Game not found"; 502 → "chess.com did not answer" with an "Open on chess.com" link (the URL comes from the 502 body's `error.url`). Arrow keys, Home and End step through plies. |
| `/puzzles` | Puzzle trainer (themes picker, own/lichess mix), rating shown, streak |
| `/drill` | Safety-check drill: step 1, multiple choice "what does their last move threaten?"; step 2, play a move |
| `/scenarios` | List grouped by theme → `/scenarios/run/[id]`: play vs the engine, moves left, result + debrief |
| `/openings` | Your openings from your last 100 games: what you play, where you go wrong, a drill on those positions (spec 14) |
| `/lessons` | Topics for the band (recommended ones first), each with lesson + free tutorial links → `/lessons/[id]` (sections, boards, quiz) |
| `/coach` | Chat with suggestions ("Why do I keep losing pieces?"), shows the remaining daily messages |
| `/me` | Account, sync now, last synced, logout, delete account |

## Layout and UI rules
- **Mobile first (390 px):** bottom tab bar with Today, Puzzles, Train (drill, scenarios, openings),
  Learn (lessons, coach), Me. **Desktop (≥1024 px):** left sidebar with the same items, content max
  1100 px, board max 560 px.
- **Board:** full width on mobile. Our own colours: light `#eedfc4`, dark `#b08862`. Highlight the
  last move. Promotion dialog from react-chessboard. Tap-to-move and drag both work.
- Respect `prefers-color-scheme` (dark default background `#111418`) and `prefers-reduced-motion`.
- Accessibility basics: every button has a label; focus is visible; colour is never the only signal
  (labels also show text: "Blunder", "Mistake").
- Loading: `loading.tsx` skeletons per route. Errors: `error.tsx` with a retry button.
- No external fonts: use the system font stack. No analytics, no ads, no trackers.

## Chess on the client
- `components/Board.tsx` wraps react-chessboard. Props: `fen`, `orientation`, `onMove(uci) → boolean`,
  `lastMove`, `arrows`. It validates with chess.js before calling `onMove`.
- `lib/chess.ts` has helpers: `uciToSan(fen, uci)`, `applyUci(fen, uci)`, `legalMoves(fen)`.

## PWA
- `app/manifest.ts`: name "ChessClimb", short_name "ChessClimb", `display: standalone`, theme
  `#111418`, start_url `/today`, icons 192/512 PNG + maskable. Generate the PNGs with route handlers
  using `ImageResponse` (`app/icons/[size]/route.tsx`), so no binary files are committed.
- `public/sw.js` (hand-written, ≈80 lines, registered from a client component in the root layout):
  - precache `/today`, `/puzzles`, `/offline`;
  - cache-first for `/_next/static/*`;
  - network-first for pages, falling back to the cache and then `/offline`;
  - never cache `/api/*` except `GET /api/puzzles/batch` (stale-while-revalidate).
- **Offline puzzles:**
  - the puzzle page keeps the next 50 puzzles from `/api/puzzles/batch` in `localStorage`;
  - attempts made offline go into a `localStorage` queue and are POSTed to `/api/puzzles/attempts/bulk`
    once online.
- Install prompt: a small "Install app" button when `beforeinstallprompt` fires.

## Files (representative)
```
apps/web/app/layout.tsx  app/(public)/{page,login,verify}  app/(app)/{today,ladder,insights,games,review/[id],puzzles,drill,scenarios,openings,lessons,coach,me,onboarding}
apps/web/app/api/[...path]/route.ts  app/api/auth/*  app/manifest.ts  app/icons/[size]/route.tsx  app/offline/page.tsx
apps/web/components/{Board,MoveList,NavBar,ProgressBar,Sparkline,GoalCard,WeaknessCard,PuzzleTrainer,ChatBox}.tsx
apps/web/lib/{api,types,chess,offline}.ts  apps/web/public/sw.js  apps/web/middleware.ts
```
