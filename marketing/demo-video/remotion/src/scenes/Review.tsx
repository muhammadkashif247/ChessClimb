import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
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
import { must, stillBox } from '../manifest/lookup';
import type { Box, ClipEntry, Manifest } from '../manifest/types';
import { FPS, H } from '../theme';

const CLIP = 'review-step';
/** The glyph shot uses the review still (glyph boxes measured at the same instant as the screenshot). */
const STILL = 'review-step-dark';
/** Clip plays until this scene frame; the still takes over for the glyph shot and holds to the end. */
const SHOT_AT = 100;
/** Caption word starts: Blunders, Mistakes, Brilliancies. Each ring appears with its word. */
const WORD_AT = [110, 113, 116];
const CAPTION_AT = 110;

/** Raw clip from the trimmed start for SHOT_AT frames at 1x. */
const clipSegs = (clip: ClipEntry): ClipSeg[] => {
  const from = clip.startTrimMs ?? 0;
  return [{ fromMs: from, toMs: from + (SHOT_AT * 1000) / FPS }];
};
/** Glyph key for the first clip event whose label matches, e.g. "glyph:8 Blunder" gives "glyph:8". */
const glyphKey = (clip: ClipEntry, kind: RegExp): string => {
  const e = must(clip.events.find((ev) => ev.label !== undefined && kind.test(ev.label)), `glyph ${kind}`);
  return must(e.label?.match(/^glyph:\d+/)?.[0], `glyph key in ${e.label}`);
};
/** Camera focus on the lower move list: the still's box clipped to the viewport (it runs off the bottom). */
const listFocus = (list: Box): Box => ({ x: list.x, y: list.y, w: list.w, h: Math.min(list.h, H - list.y) });

export const reviewCues = (m: Manifest): Cue[] => {
  const clip = must(m.clips[CLIP], CLIP);
  const tl = timeline(clipSegs(clip), FPS);
  return [...clickCues(clip.events, tl, FPS), ...WORD_AT.map((frame) => ({ frame, sfx: 'pop' as const, volume: 0.6 }))];
};

/** Live review clip, then the still for the glyph shot: Blunder, Inaccuracy and Brilliant badges ring as their words land. */
export const Review: React.FC = () => {
  const { manifest } = useFilm();
  const clip = must(manifest.clips[CLIP], CLIP);
  const tl = timeline(clipSegs(clip), FPS);
  const focus = listFocus(stillBox(manifest, STILL, 'moveList'));
  const blunder = glyphKey(clip, /Blunder/);
  const mistake = glyphKey(clip, /Inaccuracy/);
  const brilliant = glyphKey(clip, /Brilliant/);
  const keys: CameraKey[] = [
    { frame: 0, zoom: 1 },
    { frame: 60, zoom: 1 },
    { frame: 90, box: focus, zoom: 2.2 },
    { frame: 240, box: focus, zoom: 2.2 },
  ];
  const rings = [
    { key: blunder, at: WORD_AT[0] },
    { key: mistake, at: WORD_AT[1] },
    { key: brilliant, at: WORD_AT[2] },
  ];

  return (
    <AbsoluteFill>
      <Stage>
        <VirtualCamera keys={keys}>
          <Sequence durationInFrames={SHOT_AT}>
            <Screen clip={CLIP} segs={clipSegs(clip)} />
            <Cursor path={cursorPathFromEvents(clip.events, tl, FPS)} />
          </Sequence>
          <Sequence from={SHOT_AT}>
            <Screen still={STILL} />
            <LinkMask left={1300} top={66} width={176} height={36} color="#f8fafc" />
            {rings.map((r) => (
              <Highlight key={r.key} box={stillBox(manifest, STILL, r.key)} at={r.at - SHOT_AT} pad={6} />
            ))}
          </Sequence>
        </VirtualCamera>
      </Stage>
      <Scrim strength={1} />
      <Caption text="Every move, judged." accent="judged" at={6} until={96} plate />
      <Caption text="Blunders. Mistakes. Brilliancies." accent="Brilliancies" at={CAPTION_AT} until={226} plate />
    </AbsoluteFill>
  );
};
