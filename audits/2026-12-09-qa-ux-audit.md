# ChessClimb audit: 9 Dec 2026

**Sources:**
- live QA and UX walk-through in Chrome (account kashifrb, production);
- code audit of how every training feature is built;
- read-only production data check.

## The verdict in one line
The training **is** built from your games: 119 own puzzles, 30 scenarios, endgames and opening mistakes, all from your newest 100 games. The app **hides the evidence**, though. Puzzles, drills and the coach rarely say which game, which move, what you played or what you should have played, so it feels generic.

## What your data actually says (production)
| Measure | Value |
|---|---|
| Games | 974 stored, 107 analysed (newest 100 kept current) |
| Own puzzles | 119, **all rated 767** (game rating + 300), never attempted |
| Scenarios | 30 (25 opening traps, 4 missed wins, 1 conversion) |
| Opening errors | 2.4 per game (top weakness) |
| Blunders | 2.8 per game |
| Losses with half the clock unused | 55% |
| Puzzle rating shown | 1316: chess.com *tactics* rating copied at sign-up |
| Goals | **every weekly goal stored twice** |

## Puzzle check: all 119 own puzzles re-checked with full Stockfish
**Method:** Stockfish 17 on the Mac, 2M nodes, MultiPV 3, for every user move in every puzzle.

| Check | Result |
|---|---|
| The move you played was really bad | **Yes**: 97 of 100 comparable cases dropped more than 2 pawns. The source mistakes are real. |
| Step 1 answer is Stockfish's best | 112 of 119. **7 are not best**; their hints point to the wrong move. |
| Step 1 is the *only* good move | **41 of 119 are ambiguous**: another move is just as good (within 0.5 pawns) or also clearly winning, and gets marked wrong. |
| Step 2 (69 puzzles have one) | **21 not best, 23 ambiguous.** Step 2 comes from the browser's shallow line, and sometimes it's a quiet move like `h3` or castling. |
| Answer actually wins something | Only 58 win 1 pawn or more, or mate. **40 just reach "about equal" or "still worse"**: defensive saves, but the hint says "find the forcing move". |
| Fully clean puzzles (best, unique, every step) | **50 of 119.** |

**Hints:**
- **Piece and square:** step 2 of the hint reveals the piece and square of the *stored* answer. It is right whenever the stored answer is right, but it gives the move away. Where the answer isn't best (28 steps), the hint points the wrong way.
- **"Idea":** this line comes from the tags of *your mistake*, not from the solution:
  - "opening", "tactic" and untagged puzzles (about 73) fall back to "find the forcing move";
  - `hangingPiece` means *you* hung a piece, but the hint says "Idea: hanging piece" as if the answer captures one.
- **The AI hint sentence** is pitched at a 1316 rating (the wrong rating band).

**Root cause:** puzzles are cut from the browser's fast, shallow analysis (60–150k nodes) with no check that the answer is unique or wins something.

**Fix:**
- Only make a puzzle when the best move is clearly better than the second best, *and* it wins at least about 1.5 pawns or mates. Defensive saves become a separate "Find the save" kind with the right wording.
- Keep only step 1 unless step 2 is forcing.
- Accept any move within about 0.3 pawns of best.
- Derive the hint idea from the solution: capture, check, or mate threat.
- Run a deeper check on just the puzzle positions (a few seconds each) before a puzzle is saved.

## A. Bugs

| # | Sev | Where | Problem | Fix |
|---|---|---|---|---|
| 1 | Major | Puzzles, `/me`, AI | "Puzzle rating 1316" is chess.com's tactics rating (`sync/refresh.rs:17`). It is not the puzzle's rating, and not earned here. It makes the AI coach talk to you as a 1200–1400 player (`PuzzleTrainer.tsx:22`), and it creates a fake "transfer" weakness: "849 above game rating". | Seed from game rating, or hide it for own puzzles. Show the puzzle's own rating. Use game rating for the AI band. Drop `transfer`, or base it only on in-app attempts. |
| 2 | Major | Goals | Each weekly goal exists twice in the DB, e.g. "Solve 50 puzzles" ×2. | Unique `(user_id, week_start, kind)`, plus dedupe. |
| 3 | Major | Analyser badge | Shows "Paused 100/100" when everything is done (a review page pauses the runner). | Hide the badge when nothing is left. |
| 4 | Major | Review page | Opens empty ("0 of 42 positions", accuracy —) and re-analyses for 10–15 s, even for games already analysed. | For the newest 100, load the stored analysis instantly; analyse live only for older games. |
| 5 | Major | Coach | Replies show raw `**bold**` (`CoachBubble.tsx` ignores the existing `MarkdownLite`). | Render with `MarkdownLite`. |
| 6 | Minor | Train | "119 due" counts never-attempted puzzles from *all* games. The session draws only from the newest 100 (`progress/mod.rs:34` vs `select.rs:117`). | Same predicate as the session; say "N from your games". |
| 7 | Minor | Puzzles | The theme picker lists Lichess themes your own puzzles never have; picking one silently shows everything (`select.rs:36`). "My weaknesses" doesn't filter. | For own puzzles, list your real themes with counts; no silent fallback. |
| 8 | Minor | Goals vs Today | The weekly "puzzles solved" goal counts library solves; Today counts own only. Goal and plan disagree on "done" / "active". | Count own puzzles only. |
| 9 | Minor | Several pages | React hydration error #418 (likely locale date strings). | Format dates on the client, or use fixed UTC formatting. |
| 10 | Minor | Analyser panel | The game label has no year ("18 Dec" means 2025). "Downloaded 974 games in 1 months". | Add the year when it isn't the current year; say "974 games downloaded". |
| 11 | Minor | Openings | Opening cutoff differs: ply < 24 in one place, move < 15 in another, so the counts disagree. | One cutoff. |

## B. Why it doesn't feel like *your* training

| Feature | Today | Should show |
|---|---|---|
| **Your puzzles / Fix your mistakes** (same feature, two cards) | "From your game" link only | Header: "vs Denis5440 · 8 Dec · move 6: find what you missed". After solving: "You played b5 (−38% win chance); best was Nf5". The weakness it trains ("opening error"). |
| **Habit question** | Generic fallback for most puzzles (only 4 tags map) | Uses the real tag of that move: "You left your knight undefended". |
| **AI coach** | Gets tag names only ("opening"), so it can only give generic advice | Gets your 5–8 worst recent moves (game, opponent, move, played vs best, eval swing), weakness evidence numbers, and repeated opening mistakes; cites them with links to the review. |
| **Scenarios** | 30 near-identical rows ("Survive the attack vs Fabb29, Move 4, 5, 7…") | Grouped by game, with date and result; "You were +3.2 here and drew". |
| **Endgames** | Same game repeated ×9 | Grouped by game; endgame type; move number and eval swing. |
| **Openings: Where you go wrong** | 20 rows, every one "1× in your games" | Only moves you repeated (2× or more), each linked to its games. |
| **Safety drill** | Not linked to any game | "From your game vs X, move N, where you hung your knight". |
| **Today plan / Lessons** | "Solve 10 puzzles", generic lesson | "Because you hung a piece in 7 of your last 20 games" on each item. |

## C. UX

1. **Four puzzle entry points.** The sidebar's Puzzles, Train → Your puzzles, Fix your mistakes, Puzzle practice and Puzzle rush overlap. Merge "Fix your mistakes" and "Your puzzles"; keep the extras under "Extra practice".
2. **Hidden pages.** Insights, Goals, Ladder and Coach aren't in the navigation; they are only reachable through links on Today.
3. **Board coordinates** are tiny and faint. There's no "you play Black, board flipped" cue.
4. **"Install app"** is pinned on every page, next to the badge. Show it once, or move it to Me.
5. **Raw chess.com opening names** ("Kings Pawn Opening Kings") need tidying.
6. **Today contradicts itself.** "Opening errors are improving" and "still 2.4" appear together, and the goal shows as done and active at once.
7. **AI model list** has no "recommended" pick.

## D. Works well
- The review page's move labels, key moments and "Game story" with real evals.
- Endgames and scenarios show opponent and date.
- Friendly not-found pages; no crashes on bad URLs; pages load in under about 3 s.
- Clear BYOK explanations.

## Not covered
- Mobile viewport: Chrome's window resize didn't apply.
- Full keyboard pass.
- Completing scenarios, rush and vision runs.
- Play the computer and the analysis board.
- Destructive actions: delete, log out, AI key, device code. Skipped on purpose.

## Fix plan, in order of impact
1. **"Show me it's mine"** (A1, A5, B: puzzles and coach):
   - puzzle provenance card and after-solve reveal;
   - correct puzzle rating and AI band, drop the fake weakness;
   - the coach gets your real moves, and its replies render properly.
2. **Correctness:**
   - duplicate goals (A2);
   - badge (A3);
   - instant review for analysed games (A4);
   - the Train count, theme picker and goal counts (A6–A8);
   - hydration error, label year and download line (A9–A10).
3. **Group and explain:**
   - scenarios and endgames grouped by game;
   - repeated-only opening mistakes;
   - safety drill provenance;
   - a "because …" line on the plan and lessons;
   - merge the duplicate puzzle cards;
   - navigation for Insights, Goals and Coach.
