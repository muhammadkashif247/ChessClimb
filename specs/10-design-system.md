# 10 · Design system ("Night board")

Source: `research/ui-ux-audit.md`. This spec is the source of truth for look, type and motion in
`apps/web`. Waves: **W1** foundation (this spec, all of it), W2 Today hero + plan checklist,
W3 puzzle feedback, W4 AI coach cards. Later waves reuse these tokens; they add none ad hoc.

## Principles
- Dark first. One vivid accent (mint) is the only filled-primary colour on a view.
- Gold means achievement only (streaks, rungs, plan complete). Never on buttons.
- Danger means loss, error or destructive. State is never carried by colour alone (icon or text too).
- Motion only on meaningful, infrequent moments plus press feedback. Everything respects
  `prefers-reduced-motion` (the global reset in `globals.css` stays).
- Plain CSS and Tailwind 4. No animation library. No icon library: inline SVG.

## Tokens
Existing token names stay (60+ files use them); only values change. New tokens are added.
All live in `@theme` in `app/globals.css`; the light theme overrides them in the existing
`@media (prefers-color-scheme: light) :root` block.

| Token | Dark | Light | Use |
|---|---|---|---|
| `canvas` | #0e1116 | #f6f5f1 | page |
| `surface` | #151a21 | #ffffff | cards (level 1) |
| `surface-2` (new) | #1b222b | #fbfaf7 | hero, hover, raised |
| `surface-3` (new) | #232c37 | #efede7 | pressed, inputs, chips |
| `line` | #262e39 | #dcd8cf | hairlines, card borders |
| `line-strong` (new) | #3a4452 | #b9b4a9 | progress tracks, input borders |
| `ink` | #f1efe9 | #14171c | primary text |
| `subtle` | #a9b1bd | #4a515c | secondary text |
| `faint` (new) | #8a93a1 | #626a76 | captions, ≥13px only |
| `accent` | #5ee0a0 | #1b7a4b | primary action, progress fill, success |
| `accent-ink` | #04210f | #ffffff | text on accent |
| `accent-soft` (new) | rgb(94 224 160 / .14) | rgb(27 122 75 / .10) | tinted backgrounds |
| `gold` (new) | #f5c451 | #8a5a00 | achievement |
| `danger` | #ff7b72 | #b3261e | loss, wrong, destructive |
| `warn` | #f0b43c | #8a5a00 | caution |
| `info` (new) | #7db4ff | #1f5fb8 | informational links/eval |

Text pairs must stay ≥4.5:1 (ink, subtle, faint on canvas/surface/surface-2; accent-ink on accent).
Re-measure if a hex changes.

Radius: `--radius-sm` 8px (chips, inputs), `--radius-md` 12px (buttons), `--radius-lg` 16px (cards),
`--radius-xl` 24px (hero). Spacing stays Tailwind's 4px scale.

Elevation: surfaces step up instead of shadows. `card-hero` (new utility): `surface-2`, radius-xl,
padding 1.5rem, `box-shadow: inset 0 1px 0 rgb(255 255 255 / .04), 0 8px 24px -12px rgb(0 0 0 / .6)`.

## Typography
Fonts via `next/font/google` (self-hosted at build, no runtime request): **Inter** (UI/body,
`--font-sans`) and **Space Grotesk** (headings and display numbers, `--font-display`), subset
latin, `display: swap`. Body uses `font-variant-numeric: tabular-nums` globally (a stats app;
digits must line up).

| Role | Size / line-height | Weight | Tracking | Font |
|---|---|---|---|---|
| `text-display` | 3.5rem / 1 | 700 | -0.02em | display |
| h1 (`text-h1`) | 1.75rem / 1.2 | 650 | -0.02em | display |
| h2 (`text-h2`) | 1.25rem / 1.3 | 600 | -0.01em | display |
| body | 1rem / 1.55 | 400 | 0 | sans |
| `text-overline` | 0.75rem / 1.3 | 600 | +0.06em, uppercase | sans |

`h1`, `h2` get the display font, tracking and `text-wrap: balance` in a base style, so pages need no
edits; their Tailwind size classes still apply. Inputs stay 16px on mobile.

## Motion
Tokens: `--ease-out: cubic-bezier(0.2, 0, 0, 1)`; `--dur-fast` 150ms, `--dur-base` 250ms,
`--dur-slow` 400ms, `--dur-fill` 700ms.

| Recipe | Spec |
|---|---|
| Page enter | `rise`: opacity 0 → 1, translateY 8px → 0, 250ms ease-out, on the `(app)` main content wrapper |
| Stagger (W2) | `animation-delay: calc(var(--i) * 60ms)`, max 6 items |
| Button | hover: background steps to `surface-2` (primary: brightness 1.08); `:active` scale .96; 150ms |
| Focus | 3px accent outline, offset 2px; on `btn-primary` the outline is `ink` |
| Progress fill | fill uses `transform: scaleX`, origin left; animates from 0 on first paint, 700ms ease-out, 150ms delay |
| Skeleton | shimmer: a 1.4s linear gradient sweep instead of `animate-pulse` |

## Components (W1)
- **ProgressBar**: 10px high, track `line-strong`, accent fill with a soft glow
  (`0 0 12px -2px` accent at 45%), fill-from-zero animation. Same props and ARIA as today.
- **NavBar**:
  - **Mobile:** bottom bar on `surface/95` with backdrop blur and `pb-[env(safe-area-inset-bottom)]`. Each tab shows a 22px inline-SVG icon (stroke 1.75, `aria-hidden`) above a 12px/500 label. The label text is unchanged. Active tab: `ink` text plus a 32×3 accent pill above the icon. Inactive tabs: `subtle`.
  - **Desktop sidebar:** a wordmark in the display font. Items are 40px high with 20px icons. The active item gets `surface-2` and a 3px accent left bar. `aria-current` is kept.
- **Root layout**: `viewport.viewportFit: 'cover'`; `themeColor` is an array for dark (#0e1116) and
  light (#f6f5f1).
- **WeaknessCard**: drop the meaningless "Priority N%" line and bar; the first card shows an
  overline "Biggest leak".
- **Animation utilities** (Tailwind 4 `--animate-*` theme vars, keyframes inside `@theme`):
  `animate-rise` (page enter), `animate-fill` (progress fill, `scaleX` 0 → 1), `animate-shimmer`
  (skeleton). Components use these class names; no other keyframes.
