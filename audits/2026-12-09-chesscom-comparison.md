# chess.com vs ChessClimb: improvement features (9 Dec 2026)

Observed in Chrome on the user's chess.com account. It is a **free account**, so Diamond Insights and per-phase skill scores were paywalled and not visible. No rated puzzles or games were touched, so puzzle hint and wrong-move behaviour on chess.com is **unverified**.

This document studies patterns only. ChessClimb must not copy chess.com names, art, sounds or wording (CLAUDE.md).

## How chess.com runs the improvement loop (observed)

| Area | What they do well | Where they're weak |
|---|---|---|
| **Game review** | <ul><li>Summary before the board: accuracy, counts per move label, a per-game "performance" number.</li><li>Then one big primary button, and a single "Next" for every step.</li><li>On a mistake: **Explain** plays the refutation on the board, one short sentence and arrow per step, with back/forward. **Best/Try again** rewinds to before the mistake, with a stepwise hint.</li><li>The refutation is drawn as an arrow on the board.</li></ul> | <ul><li>Reasons are one generic line.</li><li>A mistake isn't queued into any practice.</li><li>The user's own skill breakdown is paywalled.</li></ul> |
| **Puzzles** | <ul><li>A progression map: levels, points, streak, a bar to the next level.</li><li>One "Solve" button.</li></ul> | Generic puzzles; nothing comes from your games. |
| **Insights** | Per-phase skill scores (opening, tactics, strategy, endgames) per time control. | All paywalled. |
| **Lessons / drills** | <ul><li>Lessons open straight into the next recommended lesson: one click, no menu.</li><li>Practice offers bots, drills, openings and custom positions.</li></ul> | Drills and lessons aren't tied to the user's mistakes. |
| **Home** | <ul><li>Three action cards: puzzles, next lesson, **review your last game**.</li><li>A streak that counts any training action (viewing a review counted).</li><li>The game list shows accuracy as blank until reviewed, which nudges a review.</li></ul> | Built around play volume, not around fixing your habits. |

## Where ChessClimb already beats them
- **Everything personal is free**: per-phase accuracy, mistake patterns and insights (paywalled on chess.com).
- **Puzzles, endgames, openings and scenarios come from your own games.** chess.com's are generic.
- **A spaced-repetition loop on your own errors**, and weekly goals tied to your weaknesses.
- **The AI coach** can explain with Stockfish facts, while chess.com gives a one-line reason.

These strengths only show if the UI **proves the content is yours** (see the QA audit). Today it doesn't.

## Gaps: what ChessClimb should adopt, ranked for a ~470 player

| # | Idea | How it looks in ChessClimb | We have today |
|---|---|---|---|
| 1 | **Source on every training card** | "Your game vs Denis5440 · 8 Dec · move 6", a mini board and "See it in the game". After solving: "You played b5 (−2.1); best was Nf5". | Only "From your game" |
| 2 | **Explain by playing it out** | In review and after a failed puzzle: animate the refutation (Stockfish PV), one plain sentence and arrow per step, back/forward, "Got it". | Text only, plus AI explain |
| 3 | **Accept every good move** | Any move within about 0.3 pawns of best passes, marked "also good". Puzzles with no single clear answer aren't puzzles. | One move only; 41 of 119 puzzles affected |
| 4 | **Gentler hints** | Hint 1: the idea from the solution ("a piece is loose"). Hint 2: highlight a region. Hint 3: the move. | The piece and square on hint 2; the idea comes from your mistake |
| 5 | **Retry from before the mistake, then queue it** | In review, every mistake gets "Try again from here". A miss adds the position to your practice queue. | Retry exists, but isn't queued |
| 6 | **Summary first, one button** | Review opens on accuracy, label counts and the 3 key moments, with one "Start" button, then "Next" or "Next mistake". | Board-first; many controls |
| 7 | **Your top 3 habits** | "Hung a piece · 56 times in 100 games", "Opening slip", "Rushed when ahead", each with "Practise this", which opens exactly those positions. | Tags exist, scattered |
| 8 | **Per-phase scores, free** | Opening / middlegame / endgame / tactics scores from your games, each linking to the matching practice. | Phase tiles in Insights, not linked |
| 9 | **Progress you can feel** | A streak that counts any training, a level bar, and "This week: hung pieces 2.1 → 1.6". | Streak and level exist; no habit trend on Today |
| 10 | **"Review your last game" first on Today** | The newest unreviewed game, with accuracy hidden until reviewed. | A "Review your loss" item |
| 11 | **The next lesson picked from your top habit** | One tap: "Because you hung a piece in 7 of your last 20 games". | A generic first lesson of your band |
| 12 | **Jump between mistakes** | Coloured dots on the eval graph that jump to the move, and a "Next mistake" button. | Graph click-to-jump exists |
| 13 | **Time awareness** | Clock per move; flag "played in 2 s" blunders and "lost with 6 min left". | The weakness metric exists, not shown per move |

## Label hygiene
"Puzzle rush" is chess.com's product name. Rename ours (for example "Timed puzzles") to keep away from their labels.

## Proposed build order
1. **Trust (QA audit, puzzle check):**
   - clean puzzles: best, unique, and actually winning;
   - accept good alternatives and use gentler hints;
   - a source on every card;
   - the correct rating band;
   - a coach grounded in your moves;
   - the correctness bugs.
2. **The loop (gaps 2, 5, 6, 7, 10, 11):**
   - explain by playing it out;
   - retry, then queue it;
   - summary-first review;
   - top 3 habits with "Practise this";
   - the last game and lesson on Today, chosen by habit.
3. **Motivation and depth (gaps 8, 9, 12, 13):**
   - per-phase scores linked to practice;
   - a habit trend on Today;
   - mistake jumping and time flags;
   - the "Puzzle rush" rename.
