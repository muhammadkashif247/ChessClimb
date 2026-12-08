# 11 · Progress, training loop and visible coaching (Waves 2–4)

Source: `research/rnd-improvements.md` (top 6) and the owner's go-ahead on 2026-12-08 ("do all").
The look comes from spec 10, and every rule in spec 09 still holds:
- BYOK only;
- Stockfish in the browser;
- AI output validated, with a template fallback.

The motivation design is deliberately kind:
- weekly streaks, never daily loss-aversion;
- XP only for real training;
- comparisons only with your own past;
- no leaderboards.

## API: `GET /v1/progress` 🔒 (new, one route, cheap SQL on request)
```
{
  analysed_games: number,
  trends: null | {               // null when fewer than 6 analysed games
    window: 10,                  // last N analysed games vs the N before (N = min(10, floor(analysed/2)))
    metrics: [{ key, recent: number, previous: number|null, better: 'lower'|'higher' }]
  },
  streak: { weeks: number, days_this_week: number, target_days: 3, active_today: boolean },
  xp: { total: number, level: number, level_xp: number, next_level_xp: number },
  since_start: { puzzles_solved, lessons_done, scenarios_passed, games_analysed },
  mistakes_due: number,          // own puzzles that are due by SRS now, or never tried
  last_active_at: string|null    // latest training activity (ISO), for welcome-back
}
```

### Trend metric keys
Computed per game over the user's analysed games, ordered by `end_time`. Each maps to a weakness key, so Insights can show a direction per weakness.

| Metric | Weakness | Better |
|---|---|---|
| `blunders_per_game` | `tactics_vision` | lower |
| `hung_pieces_per_game` | `piece_safety` | lower |
| `opening_errors_per_game` | `opening` | lower |
| `avg_seconds_per_move` | `time_use` | higher |
| `conversion_rate` | `conversion` | higher |
| `early_resign_rate` | `resigning` | lower |

Use the same tag names and definitions as the existing weakness code (`analysis/weakness`, `analysis/tags`). Omit a metric when it has no data in the window.

### Activity
These activity sources feed the streak, XP and `last_active_at`:
- `puzzle_attempts`;
- completed `lesson_progress`;
- finished `scenario_runs`;
- drill and opening-drill results, if they are stored with a timestamp.

### Streak
- An active day is a UTC day with at least one activity.
- A streak week is a week (same week start as goals) with at least `target_days` (3) active days.
- `weeks` counts consecutive streak weeks ending with last week. The current week adds 1 once it reaches 3 days. It never breaks before the week is over.

### XP
| Activity | XP |
|---|---|
| Puzzle solved | 10 |
| Puzzle missed | 3 |
| Lesson completed | 50 |
| Scenario passed | 40 |
| Scenario failed | 15 |
| Drill passed | 20 |

- 200 XP per level: `level = total / 200 + 1`, `level_xp = total % 200`, `next_level_xp = 200`.

### `/puzzles/next` change
Add the optional `source=own`. It returns only own puzzles: due SRS items first, then own puzzles never tried, most recent game first.

### Goals
Goal `progress` is clamped to `target` in the response.

### Tests
Unit tests for the streak, XP and trend window maths, plus one integration test for `/v1/progress`.

## Web: Today (W2)
- **Top strip:**
  - streak chip: flame, "N-week streak", and "d/3 days this week";
  - XP chip: star, "Level L" and a small level bar.
  - Both chips pop in. The flame plays `animate-flame` once when `active_today` is true.
- **Hero "Next step" card (`card-hero`):**
  - Overline: the time class.
  - Rating: rendered with `CountUp`, then "→ {target}".
  - Progress bar: runs from the rung floor `floor(rating/100)*100` to the target, labelled "{n} to go". The old `start_rating` maths is gone.
  - One big primary button names the first plan item that isn't done: "Start: Solve 10 puzzles". It links to that item.
  - "Sync now" is a small ghost button under it.
  - No rating yet: "Sync your games to see your rung" plus a primary Sync button.
- **Welcome back:** when `last_active_at` is null or more than 7 days ago, the hero says "Welcome back! Here's a 5-minute restart" and the plan shows only its first 3 items. There is no guilt copy and no overdue count.
- **Plan checklist:**
  - one `card` with divided rows and a `ProgressRing` showing "x of y done";
  - the first undone row is marked "Up next";
  - done rows have a check that pops;
  - all done → a gold ring, "Plan complete. Nice work!" and confetti once per day (localStorage `cc:confetti:<date>`).
- **"Am I improving?":** up to 3 `card-raised` tiles: `blunders_per_game`, `hung_pieces_per_game` and `avg_seconds_per_move`.
  - Each tile shows the recent value, a ▲/▼ arrow plus the word "better" or "worse" (green or red), and "vs previous {window}".
  - With fewer than 6 analysed games: "Analyse {6-n} more games to see your trends".
- **Coach's note** (W4), then the top weakness card ("Biggest leak", with its trend direction).
- **"Add your AI key" card:** only when no key is set. It reads "Get personal coaching from a free AI key" and links to `/settings/ai`.
- Sections stagger in, at most 6.

## Web: training (W3)
- **Puzzle feedback** (`PuzzleStatus` and the trainer):
  - **Correct:** a green banner ("✓ Solved!") that slides up, a delta chip (`▲ +9`, CountUp, pop) and a streak-in-session chip.
  - **Wrong:** a red banner ("✗ Missed it"), the board shakes once, and the best line is shown as SAN chips.
  - The Next button is primary and full width on mobile.
  - Board moves animate in 180ms.
  - `aria-live="polite"` is kept.
- **"Fix your mistakes" session**, new route `/train/mistakes`:
  - Uses `/puzzles/next?source=own&n=5`.
  - Shows progress "2 / 5".
  - After each puzzle, show the best line and a habit question for the puzzle's tag or theme. The question comes from `habitQuestion()` (lib/ai, below).
  - The end screen shows the XP earned and a button back to Today.
  - On the Train page, a top `card-hero` "Fix 5 of your mistakes" shows a badge with `mistakes_due`.
- **Ladder:**
  - Passed rungs collapse into a gold "N rungs passed" `<details>`.
  - The current rung is a hero.
  - The next 3 rungs are muted.
  - The first time the floor of the current rung is higher than the last one seen (localStorage `cc:rung`), show confetti and "New rung reached: {floor}!".
- **Insights weakness cards:** each card shows "was {previous} → now {recent}" for its mapped metric, with an Improving / Holding / Worse label. Holding means a change within 5%.
- **GoalCard:** display progress clamped to the target.

## Web: visible AI coaching (W4), all in `apps/web/lib/ai`, browser only
- **`coachNote(facts, settings)`:**
  - **Input facts:** the top weakness, 2 trend metrics, the goals and the rating → target.
  - **Output:** `{ title, body, action: { id, label }, source: 'ai'|'template' }`.
  - **Validation:** the same validator as the other AI kinds, plus every number in the output must appear in the facts. If validation fails or there is no key, a template keyed by weakness key produces a complete card.
  - **Cache:** weekly, in `ccai:note:<week_start>`.
  - **On screen:** the card is labelled "Coach's note", with "Written by your AI" or "Built from your stats".
- **Actions:**
  - A fixed id → href map:

    | Id | Href |
    |---|---|
    | `puzzles` | /puzzles |
    | `mistakes` | /train/mistakes |
    | `drill` | /drill |
    | `scenarios` | /scenarios |
    | `openings` | /openings |
    | `lessons` | /learn |
    | `losses` | /games?filter=losses |

  - AI replies may end with a line `ACTIONS: id1,id2`. `parseActions()` keeps only known ids (at most 2) and removes that line from the text.
- **Coach chips:** `suggestChips(context)` returns 4 `{id, question}`, built from the coach context (top weakness, a recent loss, the next rung, a goal).
  - **With a key:** sends the question to the existing chat.
  - **Without a key:** `templateAnswer(id, context)` gives a short factual answer plus action buttons.
  - Chat replies render the action buttons from `parseActions`.
- **`habitQuestion(tagOrTheme)`:** one-line questions, for example: hanging piece → "Before you move: what is undefended after your move?"; fork → "Which of their pieces can attack two of yours?". There is a generic fallback.
- All of these have unit tests. The key is never sent anywhere except the provider (spec 09).

## Not in these waves
- weekly recap;
- the time-vs-blunder insight;
- instant stats before analysis;
- a dark theme.
