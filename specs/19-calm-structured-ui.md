# 19 — Calm, structured UI

The owner's verdict (9 Dec 2026): pages are saturated and unstructured, hard for a non-technical player, and the
look is childish. Decided: a **clean neutral** theme (white/off-white, slate text, one deep-green accent, flat
controls, Inter, generous space). XP, levels, streak and badges **stay, restyled calm and secondary**.
Inputs: the page audit and the code audit of 9 Dec 2026 (scratchpad), summarised here.

Rules for every page:
1. **One page header**: title + one plain subtitle line. No overline labels, no uppercase.
2. **One primary action** per page (the only solid green button on screen).
3. **At most 3 sections** visible; anything else goes behind a `Disclosure` ("More detail").
4. **No repeated facts**: a fact (e.g. the opening leak) appears once per page.
5. **Plain words** (copy table below). No jargon: cp, win%, PV, SRS, band, rung, ladder, conversion.
6. **Only shared primitives** (`components/ui/*`) for headers, sections, buttons, rows, stats, badges, notices,
   empty states and segmented filters. No new ad-hoc `.card`/`.btn` markup.

## Theme (app/globals.css tokens + app/layout.tsx)
- Font: **Inter** (`next/font/google`, variable `--font-inter`) for sans and display. Weights 400/500/600 only
  (no 800/900). `--text-display` 2.5rem/600, `--text-h1` 1.5rem/600, `--text-h2` 1.125rem/600. Overline token
  removed.
- Colours: canvas `#f8fafc`, surface `#ffffff`, surface-2 `#f1f5f9`, surface-3 `#e2e8f0`, line `#e2e8f0`,
  line-strong `#cbd5e1`, ink `#0f172a`, subtle `#475569`, faint `#64748b`, accent `#166534`, accent-soft `#ecfdf3`,
  accent-ink `#fff`, danger `#b91c1c`, danger-soft `#fef2f2`, warn `#b45309`, focus `#166534`.
  Gamification tokens become calm aliases: streak → warn `#b45309`, xp → slate `#475569` (soft `#f1f5f9`),
  gold → `#a16207`. Remove `*-edge`, `accent-bright`, `info*`, `--ease-bounce`.
- Radius: sm 6px, md 8px, lg 12px, xl 16px. Chips use md, not full pills (avatars/dots excepted).
- `.btn`: 1px border, no bottom edge, no press transform, min-height 40px, weight 500, radius md.
  `.btn-primary` solid accent; `.btn-ghost` text only; `.btn-danger` outlined danger. Delete `.btn-blue`.
- `.card`: 1px line border, radius lg, no shadow or a 1px subtle shadow; delete `.card-hero` and `.card-raised`.
- Animations kept: rise, fill, shimmer, shake (wrong move). Removed: pop, flame, confetti, bounce.
  Celebrations become a check icon + one line (Confetti and CountUp removed).
- Board: muted squares (light `#eceff1`-ish / dark `#90a4ae`-ish slate-green, choose a calm pair), coordinates
  in faint ink. Progress bars flat, accent fill, no gloss.
- Nav: active tab = accent text + 2px indicator, no blob. Footer (How it works · Licences) only on public pages
  and at the bottom of More.

## Primitives (components/ui/, each with a test)
`Page`, `PageHeader({title, subtitle?, action?})`, `Section({title?, action?, tone?: 'default'|'muted', children})`,
`Button({variant?: 'primary'|'secondary'|'ghost'|'danger', href?, external?, block?, ...})` (external adds
target/rel and a visually hidden "(opens in a new tab)"), `Stat({label, value, hint?})`,
`ListRow({href?, external?, title, meta?, trailing?, leading?})`, `Badge({tone?: 'neutral'|'accent'|'danger'|'warn'})`,
`Notice({tone: 'error'|'info'|'success', children, action?})` (role alert for error, status otherwise),
`EmptyState({title, hint?, action?})`, `Segmented({options, value, onChange?|hrefOf?})`,
`Disclosure({summary, children})` (native details/summary, styled).
Keep `ProgressBar` and `PageSkeleton` (restyled). Merge the two OpeningsTable files into one. One result-word map in
`lib/labels.ts` (GameRow and scenarios/groupByGame use it). One `PIECE_NAMES`. Delete dead `Sparkline`,
`ComingSoon`, `Confetti`, `CountUp` (after removing their imports).

## Navigation: 5 tabs
**Today · Train · Games · Progress · More**
- Progress = `/insights` (label "Progress"), matches `/insights`, `/ladder`.
- More = `/me` (label "More"), matches `/me`, `/learn`, `/lessons`, `/coach`, `/analysis`, `/settings`, `/onboarding`.
- `/learn` redirects to `/me`; `/ladder` redirects to `/insights` (its content moves there).
- Train keeps its routes (puzzles, practice, rush, scenarios, endgames, openings, drill, vision, play).

## Pages
- **Today**: header "Today" + subtitle with the date-free greeting; one row of small chips (streak days, level ·
  XP) — no cards; **primary card**: rating now → next target (e.g. "467 → 500, 33 to go") with the single
  "Start: {next step}" button; **Plan**: first 3 items as ListRows, "Show all ({n})" Disclosure for the rest;
  **This week**: one Section with the top habit trend line and a "See your progress" link. Coach note, habits list,
  weekly report, weakness card and AI-key upsell leave Today (Progress or More).
- **Train**: header + primary Section "Fix your mistakes" (count, Start). Then two Sections of ListRows:
  "From your games" (Puzzles from your games, Positions to hold, Endgames, Openings, Safety drill) and
  "More practice" (Puzzle practice, Timed puzzles, Board vision, Play the computer). One-line meta each
  ("122 to review"). No 9-card grid.
- **Puzzles / Practice / Rush**: board first; under it one status line + Hint + Next. Origin header kept but one
  line. Puzzle rating and "From your game" link go into a "Details" Disclosure. "Next puzzle" is secondary until
  solved, primary after. Theme picker is a compact select labelled "Show".
- **Games**: rows = result dot + "vs {opponent}" + date; trailing "Accuracy 85" or a "Review" badge; "New" badge.
  Opening and tags move to the review page. Filters as `Segmented` (All, Wins, Losses, Draws, Not reviewed? — keep
  current All/Losses/Analysed set, just restyle).
- **Review**: loading reads "Analysing your game… 77%". Summary Section (accuracies, counts, 3 key moments,
  "Start review" primary). Step mode unchanged in behaviour; restyle only.
- **Progress** (/insights): header "Progress"; primary Section: rating chart with "next target" line (from the
  ladder); Section "Your top habits" (HabitsCard); Section "Biggest weakness" (one). Everything else (openings
  table, how games end, clock habits, phases, results, time of day, weekly goals, all targets list, coach note,
  weekly report) inside `Disclosure` "More detail". Tables never clip: horizontal scroll wrapper.
- **More** (/me): Sections in order: Account (name, last synced, Sync now), Learn (ListRows: Lessons, AI coach,
  Analysis board), Settings (AI coach settings, Sign in on another device, Install app), Your data (export,
  Delete account as danger button last). Footer links at the bottom. Puzzle score rounded.
- **Lessons**: ListRows (title, meta "Spotting tactics · 400–600", tick when done); recommended first with a Badge.
  External tutorial links move inside the lesson page.
- **Coach, Analysis, Openings, Endgames, Scenarios, Drill, Vision, Play, Onboarding, Settings, Login, public pages**:
  PageHeader + primitives + copy table; no structural change beyond the rules above.

## Copy table (UI strings; lib/labels.ts and lib/training-labels.ts are the source)
Opening slip → Opening mistake · Hung a piece → Left a piece unprotected · Missed a tactic → Missed a winning move ·
Failed to convert → Didn't finish a winning game · Blundered fast → Rushed into a big mistake · Blunders per game →
Big mistakes per game · Hung pieces per game → Pieces left unprotected per game · Under the hood → More detail ·
Accuracy by game phase → How you play at each stage · "…in the 400–600 band" → "…players rated 400–600" ·
rung/ladder → target rating · Work on → Focus · Practise this → Practice · Time use → Using your clock ·
Conversion → Finishing off a win · Tactics vision → Spotting tactics · W/L/D → Wins / losses / draws ·
Stockfish found a better move → A stronger move was available · "This puzzle: 883" → "Difficulty 883" ·
"122 due" → "122 to review" · Lost with clock to spare → Lost with time left on the clock.
Keep "Stockfish" only on How it works and in source notes.

## Done when
- Vitest, tsc, lint, build green; E2E updated for copy/nav and green.
- Sonnet screenshot pass on every page at 375 and 1280: rules 1–4 hold, no clipped tables, no 3D edges, Inter
  everywhere, one primary button per screen.
