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
import { ClipSeg, sceneFrameOf, timeline } from '../clips/timeline';
import { clickCues, Cue } from '../audio/cues';
import { useFilm } from '../film/FilmContext';
import { clipBox, must } from '../manifest/lookup';
import type { Manifest } from '../manifest/types';
import { FPS } from '../theme';

const CLIP = 'assistant';
const REPLY_MS = 7484;
const LINK_MS = 7513;
/** Raw clip time (trimmed start 1816 ms): 1x to the typing, 2.5x through typing, 1x to the reply, then the reply holds. */
const SEGS: ClipSeg[] = [
  { fromMs: 1816, toMs: 4000 },
  { fromMs: 4000, toMs: 7300, rate: 2.5 },
  { fromMs: 7300, toMs: 7700 },
];

export const assistantCues = (m: Manifest): Cue[] => {
  const clip = must(m.clips[CLIP], CLIP);
  const tl = timeline(SEGS, FPS);
  const reply = sceneFrameOf(tl, REPLY_MS, FPS) ?? 0;
  return [...clickCues(clip.events, tl, FPS), { frame: reply, sfx: 'pop', volume: 0.6 }];
};

/** Live assistant clip: panel opens, question typed, grounded reply with the move link; the camera crops to the reply. */
export const Assistant: React.FC = () => {
  const { manifest } = useFilm();
  const clip = must(manifest.clips[CLIP], CLIP);
  const tl = timeline(SEGS, FPS);
  const replyAt = sceneFrameOf(tl, REPLY_MS, FPS) ?? 0;
  const linkAt = sceneFrameOf(tl, LINK_MS, FPS) ?? 0;
  const reply = clipBox(manifest, CLIP, 'reply');
  const link = clipBox(manifest, CLIP, 'moveLink');
  const keys: CameraKey[] = [
    { frame: 0, zoom: 1 },
    { frame: 50, zoom: 1 },
    { frame: 92, box: reply, zoom: 2.3 },
    { frame: 210, box: reply, zoom: 2.3 },
  ];

  return (
    <AbsoluteFill>
      <Stage>
        <VirtualCamera keys={keys}>
          <Screen clip={CLIP} segs={SEGS} />
          <LinkMask />
          <Highlight box={reply} at={replyAt} />
          <Highlight box={link} at={linkAt} />
          {/* The cursor leaves the scene once the reply lands, so no stale ripple shows at the end. */}
          <Sequence durationInFrames={replyAt + 2}>
            <Cursor path={cursorPathFromEvents(clip.events, tl, FPS)} />
          </Sequence>
        </VirtualCamera>
      </Stage>
      <Scrim strength={1} />
      <Caption text="Ask about any game." accent="game" at={58} until={200} plate />
    </AbsoluteFill>
  );
};
