# 17 — Games tab

Goal: your recent games are one tap away, and the list itself tells you which games are worth reviewing
(pattern from the chess.com game-history study, 9 Dec 2026; no chess.com names, art or copy).

## Nav
- Six tabs: Today, Train, **Games**, Insights, Learn, Me. Games → `/games`, matches `/games` and `/review`
  (both leave Insights). Mobile bar becomes 6 columns. Own icon (a simple board/list glyph).

## API (contract: `GameSummary`)
- Add `accuracy` (mean per-move accuracy of the user's analysed moves, identical to the review page
  formula in `apps/web/lib/review/score.ts`), `mistakes`, `blunders` and `reviewed` to every list row.
  Computed in the list query from `move_analysis` (user-scoped through `games.user_id`). No new tables.

## /games page
- Title "Your games", line "Newest first. Tap a game to review it." Filters unchanged (All, Losses, Analysed),
  20 per page, Newer/Older.
- Row (whole row links to `/review/{id}`):
  - left: result word (Won/Lost/Draw, coloured) vs opponent (rating) · date (with year when not this year);
    second line: time class · you played White/Black · tidied opening name (`tidyOpeningName`).
  - right, analysed (`accuracy != null`): "Accuracy 72" (rounded), under it "2 mistakes · 1 blunder"
    ("No mistakes" when both 0). A small "New" badge when `reviewed` is false.
  - right, not analysed: a "Review" chip (it opens the live review, which analyses on the spot).
- Tags line stays.

## Done when
- API test: accuracy/mistakes/blunders/reviewed for a game with seeded `move_analysis`, null/0 without.
- Web tests: NavBar six tabs and matching; GameRow analysed vs not-analysed vs new badge.
- E2E nav tests updated; full suite green; live check on the real account.
