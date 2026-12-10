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
import { clipSegments, timeline } from '../clips/timeline';
import { clickCues, Cue } from '../audio/cues';
import { useFilm } from '../film/FilmContext';
import { must } from '../manifest/lookup';
import type { Box, Manifest } from '../manifest/types';
import { FPS } from '../theme';

const CLIP = 'review-step';
/** Move list (rows 1-9) in stage px; the manifest's moveList box runs off-screen. */
const LIST_FOCUS: Box = { x: 1153, y: 680, w: 325, h: 300 };
/** Glyph cells on the move list (stage px): !! dxe5 (move 3), ?? e4, ?! Nf3. */
const GLYPHS: { box: Box; at: number }[] = [
  { box: { x: 1444, y: 772, w: 30, h: 26 }, at: 104 },
  { box: { x: 1444, y: 820, w: 30, h: 26 }, at: 116 },
  { box: { x: 1302, y: 820, w: 30, h: 26 }, at: 128 },
];

export const reviewCues = (m: Manifest): Cue[] => {
  const clip = must(m.clips[CLIP], CLIP);
  const tl = timeline(clipSegments(clip), FPS);
  return [
    ...clickCues(clip.events, tl, FPS),
    ...GLYPHS.map((g) => ({ frame: g.at, sfx: 'pop' as const, volume: 0.6 })),
  ];
};

/** Live review clip (trimmed past the loading skeleton): camera moves from the board to the move list for the glyphs. */
export const Review: React.FC = () => {
  const { manifest } = useFilm();
  const clip = must(manifest.clips[CLIP], CLIP);
  const tl = timeline(clipSegments(clip), FPS);
  const keys: CameraKey[] = [
    { frame: 0, zoom: 1 },
    { frame: 60, zoom: 1 },
    { frame: 100, box: LIST_FOCUS, zoom: 2.2 },
    { frame: 210, box: LIST_FOCUS, zoom: 2.2 },
  ];

  return (
    <AbsoluteFill>
      <Stage>
        <VirtualCamera keys={keys}>
          <Screen clip={CLIP} />
          <LinkMask />
          {GLYPHS.map((g) => (
            <Highlight key={g.at} box={g.box} at={g.at} />
          ))}
          <Cursor path={cursorPathFromEvents(clip.events, tl, FPS)} />
        </VirtualCamera>
      </Stage>
      <Scrim />
      <Caption text="Every move, judged." accent="judged" at={6} until={72} />
      <Caption text="Blunders. Mistakes. Brilliancies." accent="Brilliancies" at={84} until={200} />
    </AbsoluteFill>
  );
};
