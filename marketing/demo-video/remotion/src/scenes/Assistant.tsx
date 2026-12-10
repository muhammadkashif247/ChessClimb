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
import { ClipSeg, clipSegments, sceneFrameOf, timeline } from '../clips/timeline';
import { clickCues, Cue } from '../audio/cues';
import { useFilm } from '../film/FilmContext';
import { clipBox, must } from '../manifest/lookup';
import type { Manifest } from '../manifest/types';
import { FPS } from '../theme';

const CLIP = 'assistant';
/** Speed ramp on raw clip time: 1x to the panel, 2.5x through typing, 1x through the reply, then hold. */
const SEGS: ClipSeg[] = [
  { fromMs: 1275, toMs: 2400 },
  { fromMs: 2400, toMs: 3900 },
  { fromMs: 3900, toMs: 6800, rate: 2.5 },
  { fromMs: 6800, toMs: 8600 },
];

export const assistantCues = (m: Manifest): Cue[] => {
  const clip = must(m.clips[CLIP], CLIP);
  const tl = timeline(SEGS, FPS);
  const reply = sceneFrameOf(tl, 6906, FPS) ?? 0;
  return [
    ...clickCues(clip.events, tl, FPS),
    { frame: reply, sfx: 'pop', volume: 0.6 },
  ];
};

/** Live assistant clip: panel opens, question typed, grounded reply with the "move 5" link, camera pushes in on the reply. */
export const Assistant: React.FC = () => {
  const { manifest } = useFilm();
  const clip = must(manifest.clips[CLIP], CLIP);
  const tl = timeline(SEGS, FPS);
  const replyAt = sceneFrameOf(tl, 6906, FPS) ?? 0;
  const linkAt = sceneFrameOf(tl, 6922, FPS) ?? 0;
  const reply = clipBox(manifest, CLIP, 'reply');
  const link = clipBox(manifest, CLIP, 'moveLink');
  const keys: CameraKey[] = [
    { frame: 0, zoom: 1 },
    { frame: 50, zoom: 1 },
    { frame: 92, box: reply, zoom: 1.55 },
    { frame: 180, box: reply, zoom: 1.55 },
  ];

  return (
    <AbsoluteFill>
      <Stage>
        <VirtualCamera keys={keys}>
          <Screen clip={CLIP} segs={SEGS} />
          <LinkMask />
          <Highlight box={reply} at={replyAt} />
          <Highlight box={link} at={linkAt} />
          <Cursor path={cursorPathFromEvents(clip.events, tl, FPS)} />
        </VirtualCamera>
      </Stage>
      <Scrim />
      <Caption text="Ask about any game." accent="game" at={58} until={170} />
    </AbsoluteFill>
  );
};
