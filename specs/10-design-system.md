# 10 · Design system ("Playful climb")

Source: `research/ui-ux-audit.md`, then the owner's choice (2026-12-08) of a **playful, game-like**
look: bright, friendly, habit-forming, very easy. This replaces the earlier dark "Night board" look.
It is the source of truth for colour, type, surfaces and motion in `apps/web`.

## Principles
- **Light only:** a warm cream page with white cards. The `prefers-color-scheme` dark override is removed, and `color-scheme: light`.
- **Big, chunky and obvious:**
  - one primary action per view;
  - buttons look pressable, with a raised bottom edge;
  - rounded everything.
- **Colours carry meaning:**
  - green = go/correct/progress;
  - orange = streak;
  - purple = XP/level;
  - gold = achievement;
  - red = wrong/loss.

  State is never colour alone: an icon or text always goes with it.
- **Own the look.** Do not copy chess.com or any other product's colours, labels, mascots, icons or sounds.
- **Tech:**
  - plain CSS and Tailwind 4;
  - no animation library and no icon library (inline SVG with `currentColor`);
  - every animation respects `prefers-reduced-motion` (the global reset stays).

## Tokens (`@theme` in `app/globals.css`)
Existing names keep working; their values change. Contrast was measured.

| Token | Value | Use | Contrast |
|---|---|---|---|
| `canvas` | #FFF8EE | page | ink 13.4 |
| `surface` | #FFFFFF | cards | |
| `surface-2` | #FFF3E0 | hover, tinted rows | |
| `surface-3` | #F6ECDD | pressed, chips, inputs | |
| `line` | #EFE3D0 | card borders (2px) | decorative |
| `line-strong` | #E2D2BA | tracks, raised card edge, input borders | decorative |
| `ink` | #2B2A33 | text | 13.4 on canvas |
| `subtle` | #5E5B6A | secondary text | 6.3 on canvas |
| `faint` | #6B6776 | captions ≥13px | 5.2 on canvas |
| `accent` | #15803D | primary buttons (white text), links, success text | 5.0 with white |
| `accent-edge` (new) | #0E5A2B | the primary button's 3D bottom edge | |
| `accent-bright` (new) | #22C55E | progress fills, rings, checks (non-text) | |
| `accent-soft` | #E7F8EC | success banner background | |
| `accent-ink` | #FFFFFF | text on accent | |
| `info` | #1971C2 (edge #125A9C) | secondary actions, info | 4.9 with white |
| `streak` (new) | #F76707, text #C25400 | flame, streak chip | text 4.6 |
| `xp` (new) | #7048E8 (soft #F0EBFF) | XP, level | 5.5 with white |
| `gold` | #FFC233 (with `ink` text) | achievements, passed rungs, plan complete | 8.8 with ink |
| `gold-ink` | #8A5A00 | gold text on light backgrounds | 5.5:1 |
| `danger` | #E03131 (edge #B02525, soft #FDECEC) | wrong, loss, destructive | 4.5 with white |
| `warn` | #C25400 | caution text | 4.6 |

The token table gives each colour only as a hex value. For tinted backgrounds, use the `soft` values given in the table.

**Radius:**
- `--radius-sm` 10px (chips)
- `--radius-md` 14px (buttons, inputs)
- `--radius-lg` 20px (cards)
- `--radius-xl` 28px (hero)

**Surfaces:**
- **`card`:** white, `2px solid line`, radius-lg, padding 1rem 1.25rem.
- **`card-raised`:** a tappable tile. Adds `border-bottom-width: 4px` in `line-strong`. On `:active` it does `translateY(2px)` and the bottom border drops to 2px.
- **`card-hero`:** radius-xl, padding 1.5rem, white, `2px solid line`, 6px bottom in `line-strong`.

**Buttons:**
- **`btn`:** white, `2px solid line-strong`, 4px bottom border, radius-md, `min-height: 48px`, font weight 800, `letter-spacing: .02em`.
  - `:active` → `translateY(2px)` and a 2px bottom border.
  - Hover (Tailwind `hover:` only, which already compiles under `(hover:hover)`) → `surface-2`.
- **`btn-primary`:** `accent` fill, `accent-edge` bottom/border, white text.
- **`btn-blue`:** `info` fill with its edge.
- **`btn-ghost`:** no border, `accent` text.
- **Focus:** a 3px `info` outline with a 2px offset on everything.

## Typography
- **Font:** **Nunito** (variable, from `next/font/google`, latin subset, `display: swap`) is used for everything. `--font-sans` and `--font-display` both point to it.
- **Numbers:** tabular numbers on the body.
- **Headings:** h1 and h2 use weight 800 and `text-wrap: balance`. The `h1, h2` base style sets the weight and `letter-spacing: -0.01em`.

| Role | Size / line-height | Weight |
|---|---|---|
| `text-display` | 3.25rem / 1 | 900 |
| `text-h1` | 1.75rem / 1.2 | 800 |
| `text-h2` | 1.25rem / 1.3 | 800 |
| body | 1rem / 1.55 | 500 |
| `text-overline` | 0.75rem / 1.3, `.06em`, uppercase class added by caller | 800 |

## Motion
**Tokens:**
- `--ease-out: cubic-bezier(0.2, 0, 0, 1)`
- `--ease-bounce: cubic-bezier(0.34, 1.56, 0.64, 1)` (scale only)
- durations: 150, 250, 400 and 700ms

**Utilities** (`--animate-*` in `@theme`, with keyframes):

| Class | Effect |
|---|---|
| `animate-rise` | page enter: opacity 0 and 8px down → in, 250ms (in `app/(app)/template.tsx`) |
| `animate-fill` | progress fill: `scaleX` 0→1, 700ms, 150ms delay |
| `animate-pop` | scale .8→1, 400ms ease-bounce (badges, checks, delta chips) |
| `animate-shake` | translateX ±6px, 3 cycles, 360ms (wrong answer) |
| `animate-flame` | scale 1→1.15→1, 600ms, once (streak) |
| `animate-shimmer` | skeleton sweep, 1.4s linear, infinite |
| `animate-confetti` | per-piece fall and fade, 1.1s; driven by `--x`, `--r`, `--d` custom properties |

Stagger: `style={{ animationDelay: `${i * 60}ms` }}`, at most 6 items.

## Shared components (W1b)
- **`CountUp`:**
  - Signature: `{ to: number, from?: number, ms?: number }`.
  - Behaviour:
    - client side, using `requestAnimationFrame` with an ease-out curve;
    - formats with `Intl.NumberFormat`;
    - renders the final value at once under reduced motion or during SSR.
  - Size: about 30 lines, with a test.
- **`ProgressRing`:**
  - Props: `{ value: number, max: number, size?: number, label: string }`.
  - Draws an SVG circle with stroke 6 in `accent-bright` on a `line-strong` track.
  - `stroke-dashoffset` animates over 700ms.
  - Has `role="img"` and an `aria-label` such as "3 of 6 done".
- **`Confetti`:**
  - 16 absolutely positioned spans in `accent-bright`, `gold`, `xp`, `streak` and `info`, with random `--x`/`--r`/`--d`.
  - Uses `animate-confetti` and unmounts after 1.2s.
  - Renders nothing under reduced motion.
- **`ProgressBar`:** 14px high, `line-strong` track, `accent-bright` fill with `animate-fill` and a 1px white inner highlight on top. ARIA stays the same.
- **`NavBar`:** keeps the same items, labels and ARIA.
  - **Mobile:** white bar with a top border and safe-area padding. Icons are 26px with stroke 2. Labels are 12px/800. The active tab's icon and label are `accent`, with a `accent-soft` rounded pill behind the icon. Inactive tabs are `faint`.
  - **Desktop:** a white sidebar. The wordmark is Nunito 900 in `accent`. Items are 48px rounded-md. The active item gets `accent-soft` and `accent`.
- **`Board`:** squares are light #F3E7D3 and dark #7FA88A. The last move is `rgb(255 194 51 / .45)` and the selected square `rgb(34 197 94 / .35)`.
- **Public pages** (landing, login, verify, licences): use the same tokens and button classes. The landing gets a large Nunito 900 headline and one primary button.
- **Manifest, icons and `themeColor`:** #FFF8EE background, #15803D theme colour.
