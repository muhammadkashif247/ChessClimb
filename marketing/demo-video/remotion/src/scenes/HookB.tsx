import React from 'react';
import { AbsoluteFill, Img, Sequence, interpolate, useCurrentFrame } from 'remotion';
import { Caption } from '../components/Caption';
import { Highlight } from '../components/Highlight';
import { Screen } from '../components/Screen';
import type { Cue } from '../audio/cues';
import { fitSegs } from '../clips/timeline';
import { useFilm } from '../film/FilmContext';
import { captureUrl, clipBox, must, stillBox } from '../manifest/lookup';
import type { Box } from '../manifest/types';
import { CLAMP, FPS, H, W } from '../theme';

const CLIP = 'analysis';
const STILL = 'games-dark';
const MONTAGE = 40; // frames of game-row montage before the analyser run
const RUN = 50; // analyser run length; fitted so the counter climbs to 100

export const hookCues = (): Cue[] => [
  { frame: 0, sfx: 'riser', volume: 0.3 },
  ...Array.from({ length: 10 }, (_, i) => ({ frame: 2 + i * 4, sfx: 'pop' as const, volume: 0.3 })),
  { frame: MONTAGE, sfx: 'impact', volume: 0.4 },
];

/** Six tiles of the real game list, each jumping to a different row every 4 frames. */
const Montage: React.FC<{ src: string; box: Box }> = ({ src, box }) => {
  const frame = useCurrentFrame();
  const tw = W / 3;
  const th = H / 2;
  const s = tw / box.w;
  return (
    <AbsoluteFill style={{ opacity: interpolate(frame, [MONTAGE - 8, MONTAGE], [1, 0], CLAMP) }}>
      {Array.from({ length: 6 }, (_, i) => {
        const row = (Math.floor(frame / 4) * 2 + i * 3) % 9;
        return (
          <div key={i} style={{ position: 'absolute', left: (i % 3) * tw, top: Math.floor(i / 3) * th, width: tw, height: th, overflow: 'hidden' }}>
            <Img src={src} style={{ position: 'absolute', width: W * s, height: H * s, left: -box.x * s, top: -(box.y + row * 60) * s }} />
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/** "100 games, 3 seconds": game rows flash past, then the real analyser counts to 100 at speed. */
export const Hook: React.FC = () => {
  const { manifest } = useFilm();
  const clip = must(manifest.clips[CLIP], CLIP);
  const counter = clipBox(manifest, CLIP, 'counter');
  const list = stillBox(manifest, STILL, 'list');
  const src = captureUrl(must(manifest.stills[STILL], `still ${STILL}`).file);

  return (
    <AbsoluteFill>
      <Montage src={src} box={list} />
      <Sequence from={MONTAGE} durationInFrames={RUN}>
        <Screen clip={CLIP} segs={fitSegs(clip, RUN, FPS)} />
        <Highlight box={counter} at={12} />
      </Sequence>
      <Caption text="100 games." accent="100" at={4} until={38} />
      <Caption text="Analysed in seconds." accent="seconds" at={58} />
    </AbsoluteFill>
  );
};
