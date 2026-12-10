import React from 'react';
import { AbsoluteFill } from 'remotion';
import { Caption } from '../components/Caption';
import { Cursor } from '../components/Cursor';
import { cursorPathFromEvents } from '../components/cursor-path';
import { Highlight } from '../components/Highlight';
import { LinkMask } from '../components/LinkMask';
import { Scrim } from '../components/Scrim';
import { Screen } from '../components/Screen';
import { Stage } from '../components/Stage';
import { CameraKey, VirtualCamera } from '../components/VirtualCamera';
import { ClipSeg, timeline } from '../clips/timeline';
import { clickCues, Cue } from '../audio/cues';
import { useFilm } from '../film/FilmContext';
import { clipBox, must } from '../manifest/lookup';
import type { Box, ClipEntry, Manifest } from '../manifest/types';
import { FPS, H } from '../theme';

const CLIP = 'review-step';
const GLYPH_AT = 100;
const GLYPH_STEP = 12;
/** Up to three flagged plies (Blunder or Brilliant), in the order the capture reports them. */
const FLAGGED = /^glyph:(\d+) (Blunder|Brilliant)/;

/** Trimmed start to the first glyph (1x), then to 9.6 s at 2x so the glyphs and Next clicks fit; the last frame holds. */
const segs = (clip: ClipEntry): ClipSeg[] => [
  { fromMs: clip.startTrimMs ?? 0, toMs: 2893 },
  { fromMs: 2893, toMs: 9600, rate: 2 },
];
const flaggedKeys = (clip: ClipEntry): string[] =>
  clip.events.flatMap((e) => {
    const m = e.label?.match(FLAGGED);
    return m ? [`glyph:${m[1]}`] : [];
  }).slice(0, 3);
/** Camera focus on the lower move list: the manifest box clipped to the viewport (it runs off the bottom). */
const listFocus = (list: Box): Box => ({ x: list.x, y: list.y, w: list.w, h: Math.min(list.h, H - list.y) });

export const reviewCues = (m: Manifest): Cue[] => {
  const clip = must(m.clips[CLIP], CLIP);
  const tl = timeline(segs(clip), FPS);
  return [
    ...clickCues(clip.events, tl, FPS),
    ...flaggedKeys(clip).map((_, i) => ({ frame: GLYPH_AT + i * GLYPH_STEP, sfx: 'pop' as const, volume: 0.6 })),
  ];
};

/** Live review clip: the camera moves to the move list, where each flagged glyph is highlighted in turn. */
export const Review: React.FC = () => {
  const { manifest } = useFilm();
  const clip = must(manifest.clips[CLIP], CLIP);
  const tl = timeline(segs(clip), FPS);
  const focus = listFocus(clipBox(manifest, CLIP, 'moveList'));
  const flagged = flaggedKeys(clip);
  const keys: CameraKey[] = [
    { frame: 0, zoom: 1 },
    { frame: 60, zoom: 1 },
    { frame: 90, box: focus, zoom: 2.2 },
    { frame: 180, box: focus, zoom: 2.2 },
  ];

  return (
    <AbsoluteFill>
      <Stage>
        <VirtualCamera keys={keys}>
          <Screen clip={CLIP} segs={segs(clip)} />
          <LinkMask />
          {flagged.map((k, i) => (
            <Highlight key={k} box={clipBox(manifest, CLIP, k)} at={GLYPH_AT + i * GLYPH_STEP} />
          ))}
          <Cursor path={cursorPathFromEvents(clip.events, tl, FPS)} />
        </VirtualCamera>
      </Stage>
      <Scrim strength={1} />
      <Caption text="Every move, judged." accent="judged" at={6} until={72} plate />
      <Caption text="Blunders. Mistakes. Brilliancies." accent="Brilliancies" at={84} until={170} plate />
    </AbsoluteFill>
  );
};
