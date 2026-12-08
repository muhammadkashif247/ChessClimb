# ChessClimb UI/UX audit

Scope: `apps/web` shared styling (`globals.css`, `layout.tsx`, `NavBar`, `ProgressBar`, `PlanList`, `PuzzleStatus`, `RungList`, `WeaknessCard`, `Sparkline`, `Board`) and the Today page (source plus live text read at http://localhost:3000/today, signed in).
Not verified: screenshots. The Browser pane was not displayed, so every screenshot timed out. Mobile/desktop visual checks, the landing, verify, onboarding, learn, coach, me, settings/ai and review pages were NOT inspected visually, and I did not read their source in depth. Findings below that depend on those pages are marked source-only. A re-run with the pane visible is needed for the visual pass. I did not edit code.
Project rules found: `CLAUDE.md` and `specs/` (no design-system doc). Tokens are the 9 in `globals.css:3-13`.

## 1. Current state in numbers

- Type: system font stack only (`globals.css:13`). Sizes in use are only `text-xs/sm/base/lg/xl/2xl/3xl`; h1 is always `text-2xl font-bold`, h2 `text-lg font-semibold`. No tracking, no line-height tokens, `tabular-nums` used only ad hoc.
- Colour: 9 tokens, dark default, light via `prefers-color-scheme`. One surface level (`surface` #1b2027) on `canvas` #111418. One accent (#7cc37a). No success/loss/eval/gold tokens.
- Radius: `rounded-xl` (card 1rem), btn 0.75rem. No shadows anywhere. Borders 1px `line`.
- Motion: only `ProgressBar` width 300ms (default easing), skeleton `animate-pulse`, one spinner. Global reduced-motion reset exists (`globals.css:76-84`), good. No page, list, puzzle or celebration motion.

Measured contrast (WCAG, my calculation from declared hex):

| Pair | Ratio | Verdict |
|---|---|---|
| ink #e8e6e1 on canvas / surface | 14.8 / 13.1 | pass |
| subtle #a3a8b0 on canvas / surface | 7.7 / 6.9 | pass |
| accent #7cc37a on surface | 7.75 | pass |
| accent-ink on accent (btn-primary) | 8.5 | pass |
| danger #ff8a80 / warn #f0b43c on surface | 7.2 / 8.8 | pass |
| progress track `line` on surface (non-text, needs 3:1) | 1.27 | FAIL |
| card border `line` on canvas (1.43) | decorative; ok | cards separated only by 1.27-1.43 tone |
| Light theme: subtle / accent / warn on surface | 6.2 / 5.1 / 5.9 | pass |
| Light theme accent on canvas #f7f6f2 | 4.74 | pass, tight |
| Board light vs dark squares | 2.44 | typical for boards; fine |

Text contrast is healthy. The weakness is hierarchy and flatness, not legibility.

## 2. Ranked issues

### HIGH

1. **Progress tracks are invisible (colour/a11y, non-text contrast).** `components/ProgressBar.tsx:13` uses `bg-line` track (1.27:1 on `surface`). Used on Today, Ladder, Weakness, Onboarding. Fix: track `bg-[var(--color-track)]` = `#2a3340` on surface (ratio ~1.5 is still low; use border instead): add `ring-1 ring-inset ring-border-strong` (#3a4452) plus fill 8px high, or make track `#303a48` (1.7). Accept that a track is decorative if the fill and the `aria-valuenow` text number are present, so the real fix is to always print the number next to the bar (see 5).
2. **Progress and the "next rung" goal are buried (UI polish, the owner's core ask).** `today/page.tsx:26-57`: "Rating" card puts a 3xl number, two grey lines, a 10px bar, a tiny sparkline, a text link and a Sync button in one flat column with equal weight. The bar has no start/target labels, no percent, no "rung" concept. Fix: hero card redesign in section 4.1.
3. **Daily plan reads as a list of identical cards (UI/layout).** `PlanList.tsx:32` makes each item a full `card` with a 24px circle; no overall completion, no ring, no "next up" emphasis, done items keep full weight. 6 items = 6 heavy boxes = long scroll on mobile. Fix: single card, divided rows, progress ring in header, "Up next" accent on first incomplete, completed rows `text-subtle line-through`-free (dim to `text-subtle`, keep check). See 4.2.
4. **No feedback or celebration on puzzle result (motion/UI).** `PuzzleStatus.tsx:48-51`: result is a text line change inside an `aria-live` paragraph; no colour, icon, or motion for correct/wrong. State is carried by words only, but there is no distinct treatment, so it feels dead. Fix: coloured status banner + icon + 200ms enter; board flash on the target square. See 5.
5. **Semantic status colours missing (colour).** `globals.css:3-13` has `danger` and `warn` but no success distinct from accent, no gold, no eval/win/loss tokens. Rating delta `+12` / `-8` in `PuzzleStatus.tsx:36-37` is plain subtle text. Fix: add tokens in section 3.2; show deltas as coloured chip with arrow glyph (`▲ +12`, `▼ -8`) so colour is never alone.
6. **Mobile nav: text-only tabs, 5 items, no icons (layout/UI).** `NavBar.tsx:33-37`: labels only, `text-sm`, active state is colour only (trigger: state by colour alone, though `aria-current` covers AT). Fix: icon + label stacked, active pill indicator and weight change; see 4.5. Also bar ignores `env(safe-area-inset-bottom)`: add `pb-[env(safe-area-inset-bottom)]` and `viewport-fit=cover` in `layout.tsx:16-20` (installed PWA on iPhone puts the bar under the home indicator).

### MEDIUM

7. **System font only; no display face (typography).** `globals.css:13`. Looks like an unstyled admin tool and renders differently per OS. Fix: Inter-class UI face plus a distinct numeric/display face, see 3.1.
8. **Flat type scale, no tracking, h1 same as everywhere (typography).** `text-2xl font-bold` h1 (all pages, e.g. `today/page.tsx:24`, `me/page.tsx:9`). Bold 700 at all sizes, no `tracking-tight` on headings (needs -0.01 to -0.02em at >=24px), `leading` left at Tailwind pairing. Fix: scale in 3.1, defined as `--text-*` theme vars with line-height.
9. **`tabular-nums` inconsistent (typography).** Present on `Today` rating and WeaknessCard `dd`, missing in `RungList.tsx:26`? present; missing on game rows, ratings in GameRow/Insights tables (check `components/GameRow.tsx`, `OpeningsTable.tsx`, `RatingChart.tsx`; source not read deeply). Fix: global `.num { font-variant-numeric: tabular-nums }` utility and apply to every rating, clock, count, percent; also `font-feature-settings` not needed.
10. **Cards are borderline invisible and uniform (UI).** `globals.css:55-61`: `surface` vs `canvas` is 1.1:1 luminance step and `line` border 1.27:1; no elevation hierarchy, so hero, normal and nested cards look the same. Fix: three surface levels + `border-strong`, optional 1px top highlight, see 3.3.
11. **Plan item rows: done state is colour plus check, but title unchanged and "Done" text duplicates (copy/UI).** `PlanList.tsx:39-45`. Fix: show "10 puzzles - 3/10" with mini bar for multi-step items; single check for 1/1 items.
12. **Ladder rungs are a vertical stack of identical cards (UI).** `ladder/RungList.tsx:21-23`: passed rungs dimmed with `text-subtle` (reads as disabled), current rung only distinguished by an accent border, "Next" has no visual lock/target. 12+ rungs scroll forever. Fix: 4.3 stepper; collapse passed rungs.
13. **Weakness card: "Priority 100%" with a full bar is meaningless (copy/UI).** `WeaknessCard.tsx:42-44`. A score of 1.0 shown as percent. Fix: replace with severity label ("Biggest leak") plus the metric; drop the bar or show "2.5 / game vs ~1.0 for your level" if data exists. Copy rule: say what to do next: add a button "Train this".
14. **Links styled as underlined accent text used for primary navigation (UI).** `today/page.tsx:49,82,85`, `me/page.tsx:10` (bare `text-accent underline`, no spacing/card). `Me` page is a stub: heading + a naked link. Fix: use list-row component with chevron, 44px min target.
15. **Missing active/press feedback and hover (motion/UI).** `.btn` has no `:hover`, `:active` scale, or transition (`globals.css:34-52`). Fix: `transition: background-color,scale 150ms ease-out; &:not(:disabled):active{scale:.96}`, hover `bg` step.
16. **`transition-[width] duration-300` default easing and no first-paint fill (motion).** `ProgressBar.tsx:16`. Width is rendered server-side at final value so it never animates on load. Fix: CSS keyframe from 0 (`@starting-style` or `animation: fill 700ms cubic-bezier(.2,0,0,1) both`), see 5.
17. **No route/enter motion, skeletons abrupt (motion).** `loading.tsx:4-6` pulses grey blocks that do not match the real layout, causing a jump. Fix: match skeleton to hero card height; fade-in content 200ms.
18. **Sparkline is 128x32 px, decorative-small, no end dot, no min/max (UI).** `Sparkline.tsx:19`. On a "progress should feel rewarding" screen it is the weakest visual. Fix: show 30-day delta chip ("+14 this month") and enlarge to full card width h-16 with gradient area fill and end dot.
19. **Focus ring is 3px accent with 2px offset everywhere (UI).** `globals.css:28-31` is good (keeps trigger OK). Keep; but on accent-filled buttons the ring is the same colour as the fill, so offset only separates it. Fix: `outline-color: var(--color-ink)` on `.btn-primary:focus-visible`.
20. **PWA: `themeColor` only dark (UI).** `layout.tsx:12` `#111418` with light `prefers-color-scheme` mismatch. Fix: `themeColor: [{media:'(prefers-color-scheme: dark)', color:'#0e1116'},{media:'(prefers-color-scheme: light)', color:'#f7f6f2'}]`.

### LOW

21. Copy: "Play 2 rapid games - use at least 4 minutes (opens in a new tab)" is read-out text leaking into the visible list (page text shows it on its own line; the `sr-only` span is fine but the em dash instruction reads long). Shorten titles to a verb phrase and put detail in a second line.
22. Copy: "Not this time. The solution is below." (`PuzzleStatus.tsx:26`): upbeat alternative "Missed it. Here is the winning line:". Show SAN solution as chips, not a joined string (`:54`).
23. Copy: "Rating not available yet" appears twice (`today:34`, `RungList:33`); give a next action ("Sync now").
24. Footer "Licences" link sits under content on Today; fine, but on mobile it competes with the fixed nav (`pb-24` ok).
25. Board colours (`Board.tsx:21-22`, `#eedfc4/#b08862`) are a warm beige/brown against a cool blue-grey UI. Consider a board theme matched to the new palette (see 3.2) and keep `ThemePicker`.
26. Hard-coded rgba in `Board.tsx:23-25,80` (last-move yellow, selected green, arrow amber): move to tokens.
27. `PuzzleStatus.tsx:70`: "Puzzle rating: 1500 - Streak: 3" as one grey 14px line. Streak is a motivation lever; give it a chip with a flame glyph (or CSS-drawn icon).

## 3. Proposed design direction: "Night board"

Calm, high-contrast dark UI with one vivid mint accent, a warm gold reserved for achievement (levels, streaks), and large confident numerals.

### 3.1 Typography

- **Pairing (all free via `next/font/google`)**: **Inter** (variable, UI/body; `axes:['opsz']` not needed) + **Space Grotesk** for display numerals and h1/h2 headings (geometric, distinctive digits, has tabular-looking figures, SIL OFL, variable weight 500-700). Why: Inter is the most legible small UI face with real tabular figures (`tnum`); Space Grotesk gives a techy-sporty personality to ratings without a second heavy download. Alternative if only one font is wanted: Inter Tight for headings. Load with `display:'swap'`, subset `latin`, expose `--font-sans` and `--font-display` variables in `app/layout.tsx` and set in `@theme`.
- Always `font-variant-numeric: tabular-nums` on any rating, clock, count, percent: add utility `.num`.
- Scale (rem, line-height unitless, weight, tracking):

| Role | Size | LH | Weight | Tracking | Font |
|---|---|---|---|---|---|
| display-num (hero rating) | 3.5rem (56) | 1.0 | 700 | -0.02em | display |
| h1 | 1.75rem (28) | 1.2 | 650 | -0.02em | display |
| h2 | 1.25rem (20) | 1.3 | 600 | -0.01em | display |
| h3 / card title | 1.0625rem (17) | 1.35 | 600 | 0 | sans |
| body | 1rem (16) | 1.55 | 400 | 0 | sans |
| body-sm | 0.875rem (14) | 1.45 | 400 | 0 | sans |
| caption | 0.8125rem (13) | 1.4 | 500 | 0 | sans |
| overline | 0.75rem (12) | 1.3 | 600 | +0.06em uppercase | sans |

Never weights below 400. Inputs stay 16px on mobile. Set `text-wrap: balance` on h1/h2, `pretty` on paragraphs. Define as `--text-*` and `--text-*--line-height` in `@theme` so Tailwind classes (`text-h1`) carry the pair.

### 3.2 Colour tokens (dark default, `data-theme` or media; keep one mechanism)

Names are semantic. Ratios measured/computed from the listed hex.

| Token | Dark | Use | Ratio |
|---|---|---|---|
| `--color-canvas` | #0e1116 | page | text1 16.5 |
| `--color-surface-1` | #151a21 | cards | text2 8.1, text3 5.6 |
| `--color-surface-2` | #1b222b | raised / hero / hover | accent 9.7 |
| `--color-surface-3` | #232c37 | pressed, inputs, chips | |
| `--color-border` | #262e39 | hairlines | decorative |
| `--color-border-strong` | #3a4452 | tracks, inputs, focus-adjacent | 1.77 on s1 (decorative; real 3:1 via fill+label) |
| `--color-text-1` | #f1efe9 | primary | 16.5 on canvas |
| `--color-text-2` | #a9b1bd | secondary | 8.1 on s1 |
| `--color-text-3` | #8a93a1 | tertiary/captions (>=13px only) | 5.6 on s1 |
| `--color-accent` | #5ee0a0 | primary action, progress fill | 9.7 on s2 |
| `--color-accent-ink` | #04210f | text on accent | 10.3 |
| `--color-accent-soft` | rgba(94,224,160,.14) | tinted backgrounds | measure text on result |
| `--color-gold` | #f5c451 | streak, level-up, passed rung | 9.8 on s2 |
| `--color-success` | #5ee0a0 (= accent) | correct, win | |
| `--color-danger` | #ff7b72 | wrong, loss, destructive only | 6.4 on s2 |
| `--color-warn` | #f0b43c | caution, draw-ish | 8.8 |
| `--color-info` | #7db4ff | links to analysis, eval "white better" | 7.5 on s2 |
| `--color-eval-good/inacc/mistake/blunder` | #5ee0a0 / #f0b43c / #ff9a4d / #ff7b72 | move classification (always with icon: !, ?!, ?, ??) | all >= 6 on s2 (verify mistake) |
| `--color-win / loss / draw` | accent / danger / text-3 | game rows (add W/L/D letter) | |

Rules: mint accent is the ONLY filled-primary colour per view; gold never on buttons; danger only for loss/error/destructive. Existing hue relationships hold: accent (~160 deg) vs danger (~25 deg) vs gold (~85 deg) are >15 deg apart.
Light theme (optional, same names): canvas #f6f5f1, s1 #ffffff, s2 #fbfaf7, text-1 #14171c, text-2 #4a515c (7.8), text-3 #626a76 (5.2 on white), accent #1b7a4b (5.4 on white; use white ink), gold #8a5a00 (5.9), danger #b3261e (6.5), info #1f5fb8. Switch with one mechanism: keep `prefers-color-scheme` plus a `data-theme` override from `ThemePicker`, not both defining tokens differently.
Board: light `#e9e2d0`, dark `#6f8f72` (green-slate, harmonises with mint; contrast 2.9 between squares) as a default theme; keep brown as a picker option. Last move `rgba(245,196,81,.45)`, selected `rgba(94,224,160,.35)`.

### 3.3 Spacing, radius, elevation, borders

- Spacing: 4px base; use 4/8/12/16/24/32/48. Page gutter 16 mobile, 32 desktop; section gap 24; card padding 16 (compact) / 20 (hero 24).
- Radius: `--radius-sm` 8 (chips, inputs), `--radius-md` 12 (buttons), `--radius-lg` 16 (cards), `--radius-xl` 24 (hero), full for pills/bars. Inner radius = outer - padding gap.
- Elevation (dark mode relies on surface steps, not shadows): s1 cards no shadow; hero s2 with `box-shadow: 0 1px 0 rgba(255,255,255,.04) inset, 0 8px 24px -12px rgba(0,0,0,.6)`; modals/sheets `0 16px 48px -16px rgba(0,0,0,.7)`. Accent glow only on hero progress: `0 0 24px -6px rgba(94,224,160,.45)`.
- Borders: 1px `--color-border` on cards; `border-strong` on interactive inputs and tracks.
- Update `.card` (`globals.css:55-61`): `background:var(--color-surface-1); border:1px solid var(--color-border); border-radius:var(--radius-lg); padding:1rem 1.25rem`. Add `.card-hero`.

### 3.4 Motion system

Principle: motion on infrequent, meaningful moments (first load, progress, success); none on frequent taps beyond press feedback. All gated by existing global reduced-motion reset plus `motion-safe:` for translate/blur.

Tokens (add to `@theme`):
```
--ease-out: cubic-bezier(0.2, 0, 0, 1);          /* enters, state, fills */
--ease-spring-ish: cubic-bezier(0.34, 1.3, 0.64, 1); /* only for the level-up pop, scale only */
--dur-fast: 150ms; --dur-base: 250ms; --dur-slow: 400ms; --dur-fill: 700ms;
```
Recipes (CSS only):
- **Page enter**: `@keyframes rise{from{opacity:0;transform:translateY(8px)}}` `.page{animation:rise 250ms var(--ease-out) both}` on the route wrapper in `(app)/layout.tsx`. No exit animation (Next App Router); optional View Transitions API `@view-transition{navigation:auto}` with 150ms cross-fade (Chrome/Safari; progressive enhancement).
- **Stagger**: children `animation-delay: calc(var(--i)*60ms)`, max 6 items, `rise 300ms`. Only on Today first load.
- **Button press**: `:not(:disabled):active{scale:.96}` 150ms ease-out, `transition-property: scale, background-color`.
- **Progress fill**: `@keyframes fill{from{width:0}}` 700ms ease-out; or `transform:scaleX` with `transform-origin:left` (cheaper; avoids width layout). Delay 150ms after card enter.
- **Count-up numbers**: small client `<CountUp to={n}/>` (requestAnimationFrame, 600ms, ease-out, `Intl.NumberFormat`, tabular-nums, skip if reduced-motion or if value unchanged). ~25 lines; no library. Use for hero rating and points-to-go, not for every number.
- **Checklist tick**: check circle `scale .6->1` + stroke draw 200ms on toggle; row dims over 250ms. Initial render has no animation (render state directly).
- **Streak**: flame icon `pulse` once (scale 1->1.15->1, 400ms) when the count increments; number rolls via CountUp. Gold token.
- **Level-up / rung passed** (rare): full-width hero gets `.celebrate`: scale .98->1 spring-ish 450ms, gold ring `box-shadow` pulse 800ms, 12-16 CSS confetti dots (pseudo-elements/spans with random `--x --y` custom properties, 900ms, `linear` fade) and a toast "Rung 600 reached". Reduced motion: static gold badge and message only.
- **Puzzle correct**: banner slides up 8px + fade 200ms; target square flashes `accent-soft` 400ms; delta chip pops `scale .9->1` 200ms. **Wrong**: banner in danger, board shake `translateX +/-4px` 2 cycles 240ms (gated `motion-safe`), plus wrong-square tint; text always present.
- **Board moves**: react-chessboard `animationDurationInMs={180}` (default 300 feels slow); opponent reply delay 350ms.
- **Skeleton**: replace pulse with a 1.4s `linear` shimmer, shape-matched.
- **Library?** Not needed. Everything above is CSS keyframes/transitions plus one tiny CountUp hook. `motion` (~18-35KB gz) is justified only if you want shared-layout animation (tab indicator sliding, list reorder) or spring drag; for the nav indicator a CSS `translate` on a single absolutely positioned pill with `transition: translate 250ms var(--ease-out)` covers it. Recommendation: stay plain CSS.

### 3.5 Key component redesigns

**4.1 Today hero (replaces the Rating card, `today/page.tsx:26-57`)**
```
+--------------------------------------------------+
| RAPID                                 ▲ +14 /30d  |
| 478        ->  500                                |
| ======================..........  22 to go        |
| Rung 400 --------- 500   (4 of 9 passed)          |
| [ Start today's plan ]        sync 2h ago (ghost) |
+--------------------------------------------------+
```
- `card-hero` on surface-2, 24px padding. Overline "RAPID" (overline style). Rating 56px display, target "500" in text-2 at 24px. Progress bar 10px, accent fill with glow, rounded full, labels "start" and "target" below as caption; percent as `aria-valuetext` "78 percent, 22 points to 500".
- Primary CTA is the only filled button on the page: "Start today's plan" links to first incomplete plan item. "Sync now" becomes a ghost text button with last-sync time, `View ladder` becomes the card's whole-card link target (chevron) or caption link.
- Sparkline moves to the card's right on desktop (md: grid 2 col), full-width h-14 on mobile, gradient area, end dot.
- Empty state (no rating): illustration-free, "Sync your chess.com games to see your rung" + primary "Sync now".

**4.2 Daily plan checklist**
```
Today's plan                      (ring 3/6)  50%
+--------------------------------------------+
| (o)  Solve 10 puzzles           3/10 ====.. |   <- Up next, accent left bar
| (v)  Opening principles          done       |
| ( )  Review your loss vs Fabb29      >      |
+--------------------------------------------+
```
- One `card` with `divide-y divide-border`; row min-h 56px, whole row is the link, trailing chevron. Progress ring: 36px SVG, stroke 4, `stroke-dasharray` animated 500ms, count text centre on desktop only. Header text "3 of 6 done" (not colour alone). First incomplete row gets accent 3px left border + "Up next" overline. External links get an arrow-up-right icon, `sr-only` text kept.
- All done: ring turns gold, copy "Plan complete. Nice work.", streak chip pulses once.

**Stat cards** (Insights, WeaknessCard): grid 2 col mobile / 4 desktop; each card: caption label (text-2), 28px display value `num`, delta chip (▲/▼ with colour + sign), optional 40px sparkline. `dl` semantics kept. Weakness top card gets "Biggest leak" overline and a "Train this" accent-outline button.

**4.3 Ladder**: horizontal-on-desktop/vertical-on-mobile stepper. Passed rungs collapse to a gold check list ("3 rungs passed" expandable with `<details>`); current rung is a hero card (same as 4.1); next 2 rungs shown as muted cards with a lock-free "Next" label; rest "+5 more". Rung number in display-num. Dot connector line 2px `border-strong`, passed segment gold.

**Puzzle feedback**: status area under the board becomes a banner:
```
[✓ icon] Solved!                    ▲ +9   streak 4🔥
```
colour `accent-soft` bg with accent border; wrong: `danger` tint, ✗ icon, "Missed it. Best was Nf6+" with SAN chips; Next button is the single primary, full width on mobile, thumb-height 52px. Keep `aria-live="polite"`.

**4.5 Nav**: Mobile bar: 5 tabs, 56px + safe-area, `bg-surface-1/95 backdrop-blur`, top border; each tab stacks a 22px icon (inline SVG, stroke 1.75) over a 12px/500 label (>=12px ok, label stays visible); active: icon+label `text-1`, accent 4px dot or 32x3 pill indicator above icon sliding via `translate` transition; inactive `text-2`. Puzzles gets a slightly emphasised centre position optional. Desktop sidebar: 240px, logo mark + wordmark display font, items 40px high with 20px icon, active `surface-2` + 3px accent left bar, plus a bottom block with streak chip and rating. Keep `aria-current`.

## 4. Tiers

**About 1 day (high payoff, low risk)**
1. Add fonts via `next/font` and the type scale in `@theme`; apply to h1/h2 and numbers (issues 7, 8, 9).
2. Replace colour tokens with section 3.2 (keep old names as aliases until migrated); add gold/success/eval; fix track contrast (1, 5, 10).
3. `.btn` hover/press/transition; focus ring ink on primary (15, 19).
4. ProgressBar: 10px, track fix, fill-from-zero keyframe 700ms ease-out, optional value label (1, 16).
5. Safe-area padding on nav, themeColor array (6, 20).
6. Page-enter `rise` on `(app)/layout.tsx` main; skeletons matched to real heights (17).
7. Copy fixes 21-23.

**About 3 days**
1. Today hero card + CountUp + sparkline upgrade (2, 18).
2. PlanList as single checklist card with progress ring, "Up next", tick animation (3, 11).
3. NavBar with icons, active indicator, desktop sidebar polish (6).
4. PuzzleStatus banner, delta chip, board flash/shake, move animation 180ms (4, 5, 22, 27).
5. Stat cards, WeaknessCard rewrite (13), Me page as list rows (14).
6. Board theme to match palette, tokenise board rgba (25, 26).

**Larger**
1. Ladder stepper with collapsed passed rungs and rung-up celebration (12) plus streak system and confetti (needs backend streak/"rung passed" events, spec change).
2. View Transitions / shared-element tab indicator; decide on `motion` library only if layout animation grows.
3. Light theme with full token parity and a manual toggle, then per-theme contrast re-measurement.
4. Full visual QA pass of landing, verify, onboarding, learn, coach, settings/ai and review pages at 320px and 200% zoom (not done here), plus empty/error states and illustration/iconography set.

Notes for the implementer: re-measure every new pair after changing hex values; keep the global reduced-motion reset; no emoji in UI chrome (flame/check as SVG).
