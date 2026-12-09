# 20 — Light, dark and system themes; no breaking layouts; public-launch QA

Trigger (9 Dec 2026): the review summary's label row breaks at ~1000px (dots squashed to slivers, "Inaccuracy"
and its count overlap "Mistake", "Big mistake" wraps under its count). The owner is posting the app publicly and
wants every screen solid in light and dark, and a QA → dev loop before deploy.

## 1. Themes
- Setting: More → Settings → **Appearance**: `Segmented` System / Light / Dark. Default System.
- Stored in localStorage `cc:theme` (`system|light|dark`). Applied as `data-theme="light|dark"` on `<html>`;
  System follows `prefers-color-scheme` live (media query listener).
- **No flash**: a tiny inline script in `app/layout.tsx` `<head>` sets `data-theme` before paint;
  `<html suppressHydrationWarning>`; `color-scheme` set to match (native inputs/scrollbars).
- Tokens: every colour is a token in `app/globals.css`; dark values override them under
  `[data-theme="dark"]`. Dark palette (slate based): canvas `#0b1120`, surface `#111827`, surface-2 `#1f2937`,
  surface-3 `#374151`, line `#1f2937`, line-strong `#334155`, ink `#e5e7eb`, subtle `#9ca3af`, faint `#6b7280`,
  accent `#22c55e`-family readable on dark (pick so text-accent ≥ 4.5:1 on surface and white text on bg-accent
  ≥ 4.5:1 — e.g. accent `#16a34a` with accent-ink `#ffffff`, text links `#4ade80`), accent-soft `#052e16`,
  danger `#f87171`, danger-soft `#450a0a`, warn `#fbbf24`. Move-label dot colours, eval graph, rating chart,
  progress bars, badges, skeletons and the board all read from tokens.
- Board: light and dark square colours are tokens (dark theme uses a darker slate pair); pieces stay standard.
- `theme-color` meta for both schemes. No hard-coded `bg-white`/`text-black`/hex in components.

## 2. Layouts never break
Rules for every component (the QA suite enforces them):
- Decorative dots/icons: `inline-block shrink-0` with fixed size; never squashed.
- Label + count pairs and chip rows: `flex-wrap`, `gap`, `whitespace-nowrap` on each pair, never a fixed column
  count that can't fit the longest label; grids use `minmax(0,1fr)` / `min-w-0`.
- Long text (usernames up to 25 chars, opening names, lesson titles, AI replies, URLs): `min-w-0` +
  `truncate` or `break-words`; never overflows its card or the viewport.
- No horizontal page scroll at 320, 375, 768, 1024, 1280, 1440 px. Wide content (tables, move lists) scrolls
  inside its own box.
- Touch targets ≥ 40px; focus ring visible in both themes.
- Review summary counts: a wrapping row of pills `● Best 9`, each pair kept together.

## 3. QA (Sonnet writes and runs; Haiku fixes)
Suite `e2e/tests/qa/**` (Playwright, existing sign-in + mocks; runs on the E2E stack):
- **Layout sweep**: every app and public route (dynamic routes with real ids, review after analysis finishes,
  step mode too) × widths 320/375/768/1024/1280/1440 × light/dark: no horizontal overflow
  (`scrollWidth <= clientWidth`), no visible text element overflowing its parent box, no overlapping sibling
  text boxes, no zero-width icons/dots, screenshots saved for review.
- **Theme**: toggle persists across reload; System follows emulated `prefers-color-scheme`; no light flash on
  load in dark (first paint has `data-theme`); contrast of body text, subtle text, links and primary button
  ≥ 4.5:1 in both themes (computed from computed styles).
- **Functional crawl**: on every page click every enabled button/link that is not destructive or external
  (skip Delete account, Sign out, chess.com links, provider calls) and assert no page error, no console error,
  no 5xx, and the page still renders; keyboard: Tab reaches the primary action, Esc closes the Assistant.
- **Abuse**: long username fixture, empty states (new user with no games), offline page, bad review id,
  `?ply=9999`, double-click Start, rapid Next presses, invalid FEN in analysis, 500-char chat input.
- Output: `audits/2026-12-09-qa-report.md` — ranked findings (screen, width, theme, steps, expected, actual,
  screenshot path, suspected file). Dev fixes; QA re-runs until clean; then deploy.

## 4. Chess terminology (supersedes spec 19's copy table where they differ)
Owner, 9 Dec 2026: use the terms chess players already know from chess.com; invent nothing. Source:
`audits/2026-12-09-chess-terminology.md`. Rule: use **standard chess vocabulary** (shared by chess.com, lichess
and books); do **not** use chess.com's branded names or icons (CLAUDE.md: never copy their labels) — no
Brilliant / Great / Excellent / Miss classes, no "Game Review", "Puzzle Rush", "Game Rating", "Skill Points".

| Use | Instead of (spec 19 wording) |
|---|---|
| Best, Good, Inaccuracy, Mistake, Blunder (move classes) | Big mistake |
| Blunders per game | Big mistakes per game |
| Hanging piece / Hung a piece; Hanging pieces per game | Left a piece unprotected |
| Missed tactic | Missed a winning move |
| Failed to convert (a winning position) | Didn't finish a winning game |
| Fast blunder ("Blundered while moving fast") | Rushed into a big mistake |
| Conversion | Finishing off a win |
| Time management | Using your clock |
| Tactics | Spotting tactics |
| Evaluation shown as signed pawns: `+2.4`, `−1.3`, `0.00`, `#3` / `#-2` (from White's side on the board/graph; "for you" where it is the user's side) | clearly better / better / about equal / worse buckets |
| Engine, Stockfish, Depth, Lines, Best move, Engine line | Best moves panel, Strength Quick/Normal/Deep |
| Load FEN / PGN | Paste a position or game |
| Engine analysis (source note) | Built from your game |
| Puzzle rating 883 | Difficulty 883 |
| Blunder check (drill and lesson "A blunder check before every move") | Safety drill / safety check |
| Wins / Draws / Losses; Won / Lost / Drawn by resignation, checkmate, timeout, agreement, stalemate, repetition | — |
| Opening, Middlegame, Endgame; Book move (if shown) | — |
| Rapid / Blitz / Bullet / Daily rating | — |
| Accuracy (ours; never claim it equals chess.com's) | — |
Kept from spec 19: Opening mistake, target rating, Timed puzzles (branded alternative avoided), Play the computer,
More detail, Practice. Plain explanations may follow a term in small text, never replace it.

## 5. Familiar review layout and annotation glyphs (our own design)
Owner chose "familiar, our own": the layout players expect, with the **universal chess annotation symbols**
(NAG: `!!` `!` `!?` `?!` `?` `??`) drawn in our own style. No chess.com icons, colours, art or wording.
- Layout (review step mode): desktop ≥1024px = vertical **eval bar** (≈24px wide, white/black fill from the
  current evaluation, number at the advantaged end) + **board** (≈60% of content width, max ~640px) + **side
  panel** (≈40%, min 320px) holding: coach line for the current move, Best / Retry / Next buttons, the move list
  (scroll box), then the graph. Mobile/tablet: eval bar as a thin horizontal strip above the board, board full
  width, panel stacked below. Summary mode keeps its card but uses the same two-column frame.
- Classification and glyph (`components/MoveGlyph.tsx`, round badge, our palette tokens, text glyph inside):
  - `!!` Brilliant — best move that gives up material (a sacrifice): the mover's material (P1 N3 B3 R5 Q9) after
    the engine's best reply sequence (first 2 plies of the PV) is ≥2 lower than before, and the move is best
    (or within the "best" threshold), and the position was not already completely winning (win% before < 90).
  - `!` Best · (no glyph, subtle tick) Good · `?!` Inaccuracy · `?` Mistake · `??` Blunder.
  - Glyph shows in the move list next to the SAN and as an overlay badge on the destination square of the move
    on screen (top-right corner of the square, ~40% of square size).
- Coach line per move, chess vocabulary: "Nf3 is the best move.", "Qd6 is an inaccuracy. Best was Nc6.",
  "Bxe6 is a blunder. Best was Nf3." with the evaluation `+1.2 → −2.4`.
- Board colours (both themes) must keep black pieces readable: dark-theme square pair with ≥3:1 between black
  piece fill and the dark square (e.g. light `#a3b1bc`, dark `#6b7f8e`) — verify. Arrows use a colour visible on
  both square colours in both themes (resolve the CSS variable at runtime with getComputedStyle).
