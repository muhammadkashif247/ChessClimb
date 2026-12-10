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

## Beats (frames at 30 fps; total 1200 = 40 s)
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
