# ChessClimb launch film — storyboard and asset contract

Goal: a 40 s, 1920×1080, 30 fps MP4 that feels like a premium launch film. Every app pixel is real: captured
by Playwright from the running app (local test stack, `http://localhost:3000`, signed in with
`e2e/.auth/player.json`). No mock UI drawn in Remotion — Remotion only frames, moves, highlights and captions.
No chess.com names, logos, art or sounds anywhere.

## Look
- Canvas: near-black `#0b1120` with a slow-moving soft green/blue radial glow; app frames float as rounded
  (24 px) "device panels" with a soft shadow and 1 px `#ffffff14` border, slight 3D tilt (perspective 1600,
  rotateX/Y ≤ 6°) easing to flat.
- Type: Inter (via @remotion/google-fonts). Captions 88–120 px, weight 800, tight tracking (-0.03em), white,
  one accent word in green `#4ade80`. Sub-captions 36 px weight 500 `#9ca3af`. Max 5 words per caption.
- Motion: spring/ease-out-expo (no linear). Camera = scale + translate on the captured frame ("virtual
  camera") with motion blur feel (small scale overshoot). Transitions: fast push/zoom-through, light wipe,
  blur-dissolve. Cuts on the beat (120 BPM → a beat every 15 frames).
- Highlights: animated rounded-rect outline (2 px `#4ade80`, glow) drawn around real element boxes from the
  capture manifest; spotlight dims the rest to 55%.
- Cursor: macOS-style arrow drawn in Remotion, moved along eased bezier paths to the real element centres from
  the manifest, with click ripple + click SFX. (Live webm clips already contain real interactions; hide the
  synthetic cursor over those or make it follow the recorded click points.)

## v2 (owner feedback, 10 Dec 2026)
- ChessClimb is **free and open source**, made for everyone to use and improve — not a product that earns.
  No "Start free", no sales language. End message: **"Try it. Enjoy it. Improve it."** with
  `chessclimb-web.vercel.app` and `github.com/muhammadkashif247/ChessClimb` · "Free & open source".
- Show **all** core features: 100-game analysis in the browser, habits/weakness found, daily plan, full game
  review, puzzles from your own mistakes, lessons, AI assistant. Light/dark folds into the habits beat.
- Three candidate hooks (0–90), rendered as separate compositions `HookA`, `HookB`, `HookC`; the most engaging
  one goes into `Launch`.
  - **A "The blunder"**: slam zoom on a real `??` landing on the board, eval bar swings. "One move lost it." → "Find it."
  - **B "100 games, 3 seconds"**: the real analyser counting `Analysing 1/100 → 100/100` sped up, game rows and
    glyphs flashing past in a fast grid montage. "100 games." → "Analysed in seconds."
  - **C "Your habit, named"**: black screen, a huge number counts up `0 → 45` with "of your last 100 games",
    then the real habit row "Hanging piece" slams in and the camera pulls back to the Progress page.
    "You hang a piece in 45 of 100 games." → "Now you know."
- Fix every misalignment: highlights must hug the real element box (from the manifest, never hand-placed);
  per-glyph boxes come from the capture.

## v3 (owner, 10 Dec 2026): longer is fine — ~62 s, every beat breathes, plus the remaining features
Hook C stays (winner). Readability first: hold each key UI moment ≥ 1.5 s after it lands; captions ≥ 1.5 s.

## Beats v3 (30 fps; total 1860 = 62 s; cuts on multiples of 15)
| # | Frames | Shot | Caption |
|---|---|---|---|
| 1 Hook C | 0–90 | habit count | (as v2) |
| 2 Title | 90–165 | wordmark | "Free & open source. Powered by Stockfish." |
| 3 Analysis | 165–330 | analyser counter → "All 100 games analysed." | "Your last 100 games." / "Analysed in your browser." |
| 4 Games | 330–435 | Games tab list: accuracy, mistakes, New badges, a row hover | "Every game, one tap away." |
| 5 Habits | 435–570 | habits + weakness, light↔dark wipe | "Your habits, named." |
| 6 Today | 570–690 | plan + Start | "A daily plan to fix them." |
| 7 Review | 690–930 | review clip at readable pace: eval bar, coach line, glyph zoom, Best arrow | "Every move, judged." / "Blunders. Mistakes. Brilliancies." |
| 8 Puzzles | 930–1110 | full puzzle solve incl. "Solved!" held | "Train on your own mistakes." |
| 9 Lessons | 1110–1230 | lessons list → lesson | "Lessons for your weak spots." |
| 10 And more | 1230–1440 | fast 4-shot montage (~52 frames each, live clips): Openings, Endgames, Timed puzzles, Play the computer | one word each: "Openings." "Endgames." "Timed puzzles." "Play the computer." |
| 11 Assistant | 1440–1650 | assistant clip, reply held ≥ 2 s | "Ask about any game." |
| 12 Outro | 1650–1860 | cards → wordmark → "Try it. Enjoy it. Improve it." + links + "Free & open source" | music impact at 1650 (55.0 s) |

New capture names (dark, 1920×1080): `games` clip (scroll the Games tab slowly, hover a row; boxes: list, firstRow, newBadge),
`openings` clip (/openings: open an opening line, play/step a move; boxes: table, line), `endgames` clip
(/endgames: open one and play a move), `rush` clip (timed puzzles: start a 30-second/3-minute run, solve 1–2,
clock visible; boxes: clock, board), `play` clip (/play: setup → start vs computer → make 2 moves, computer replies;
boxes: board, setup). Keep each 5–10 s raw with natural pacing.

## Beats v2 (30 fps; total 1350 = 45 s; cuts on multiples of 15)
| # | Frames | Shot | Caption |
|---|---|---|---|
| 1 Hook | 0–90 | winner of A/B/C | — |
| 2 Title | 90–165 | wordmark | sub: "Free & open source. Powered by Stockfish." |
| 3 Analysis | 165–300 | real sync + analyser: "Downloading N/M months" → "Analysing N/100", analyser panel | "Your last 100 games." / "Analysed in your browser." |
| 4 Habits | 300–420 | Progress: top habits + biggest weakness highlighted; light ↔ dark wipe | "Your habits, named." |
| 5 Today | 420–510 | plan + Start | "A daily plan to fix them." |
| 6 Review | 510–690 | review clip, glyph zoom, Best arrow, coach line | "Every move, judged." / "Blunders. Mistakes. Brilliancies." |
| 7 Puzzles | 690–825 | puzzle clip | "Train on your own mistakes." |
| 8 Lessons | 825–930 | lessons list → a lesson page | "Lessons for your weak spots." |
| 9 Assistant | 930–1110 | assistant clip (speed-ramped) | "Ask about any game." |
| 10 Outro | 1110–1350 | cards montage → wordmark → "Try it. Enjoy it. Improve it." + both links + "Free & open source" | music impact at 1110 |

Extra capture names: `analysis` (clip: fresh account sync + analysis progress, boxes: pill, panel, counter),
`lessons` (still light/dark, boxes: list, firstLesson), `lesson` (still dark, boxes: title, body),
`review-step` boxes per move-list glyph `glyph:<ply>` and per board-glyph, `progress` boxes: habits,
habitRow0..2, weakness, chart.

## Beats v1 (superseded)
 (frames at 30 fps; total 1200 = 40 s)
| # | Frames | Shot | Caption |
|---|---|---|---|
| 1 Hook | 0–90 | Black → slam zoom into the review board as a `??` glyph pops on a square and the eval bar swings. | "One move lost it." → "Find it." |
| 2 Title | 90–180 | Board pulls back, wordmark "ChessClimb" assembles letter-by-letter, glow. | sub: "Free. Ad-free. Powered by Stockfish." |
| 3 Today | 180–360 | Today page panel tilts in; highlight the plan list, cursor to the Start button, click. | "A plan from your own games." |
| 4 Review | 360–570 | Review step mode (live clip): Next presses, glyphs `!` `?!` `??` in move list (highlight), Best arrow appears, eval bar moves; camera pans board → coach line. | "Every move, judged." / "Blunders. Mistakes. Brilliancies." |
| 5 Puzzles | 570–750 | Puzzle from your own mistake (live clip): cursor drags the solving move, success state. | "Train on your own mistakes." |
| 6 Assistant | 750–900 | Assistant panel opens on a review, a question is typed, grounded reply appears (mock LLM). Highlight a move link. | "Ask about any game." |
| 7 Progress | 900–1020 | Progress page: rating chart and habit trends; split-screen light ↔ dark wipe (same page captured in both themes). | "Watch your habits fade." |
| 8 CTA | 1020–1200 | Montage of 3 panels flying back into depth, then wordmark + URL + button-style pill. | "Climb your rating." sub: "chessclimb-web.vercel.app · Free" |

## Audio
- Music: original, synthesized in code (no downloaded tracks): 120 BPM, minor key, kick + clap + hats +
  sub bass + plucked arp + airy pad; intro riser into beat 1 drop at frame 90; final hit at frame 1020;
  fade-out last 1 s. Target −14 LUFS-ish, peaks ≤ −1 dBFS.
- SFX (synthesized): whoosh (transitions), soft click (cursor), pop (glyph/highlight), riser (pre-drop),
  impact (CTA). Mixed under the music.

## Asset contract (`remotion/public/capture/`)
- `stills/<name>-<theme>.png` — full-page-viewport screenshots at viewport 1920×1080, deviceScaleFactor 2
  (3840×2160), for zooms.
- `clips/<name>.webm` (or .mp4) — Playwright `recordVideo` at 1920×1080 for live interactions.
- `manifest.json`:
```json
{
  "viewport": { "width": 1920, "height": 1080, "scale": 2 },
  "stills": { "<name>-<theme>": { "file": "stills/…png", "boxes": { "<key>": { "x":0,"y":0,"w":0,"h":0 } } } },
  "clips": { "<name>": { "file": "clips/…webm", "durationMs": 0,
      "events": [ { "tMs": 0, "type": "click|drag|type|appear", "x":0, "y":0, "label": "…" } ],
      "boxes": { "<key>": { "x":0,"y":0,"w":0,"h":0, "tMs": 0 } } } }
}
```
Boxes are in CSS px of the 1920×1080 viewport. Required names: `review-step` (still, light+dark, boxes:
board, evalBar, moveList, coachLine, glyphBlunder, nextButton, bestButton), `review-step` (clip), `today`
(still light+dark, boxes: plan, startButton, heading), `puzzle` (clip, boxes: board, status), `assistant`
(clip, boxes: panel, input, reply, moveLink), `progress` (still light+dark, boxes: chart, habits), `games`
(still dark).
