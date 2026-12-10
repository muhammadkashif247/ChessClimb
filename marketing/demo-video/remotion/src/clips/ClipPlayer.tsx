import React from 'react';
import { Freeze, OffthreadVideo, Sequence } from 'remotion';
import { useFilm } from '../film/FilmContext';
import { captureUrl, must } from '../manifest/lookup';
import { W, H, FPS } from '../theme';
import { ClipSeg, SOURCE_FPS, timeline } from './timeline';

const FILL: React.CSSProperties = { position: 'absolute', left: 0, top: 0, width: W, height: H };

/** Plays a live clip as speed-ramped slices, then freezes on the last frame. */
export const ClipPlayer: React.FC<{ clip: string; segs: ClipSeg[] }> = ({ clip, segs }) => {
  const { manifest } = useFilm();
  const file = captureUrl(must(manifest.clips[clip], `clip ${clip}`).file);
  const tl = timeline(segs, FPS);
  const last = tl[tl.length - 1];
  const sourceFrame = (ms: number) => Math.max(0, Math.round((ms * SOURCE_FPS) / 1000));

  return (
    <>
      {tl.map((s, i) => (
        <Sequence key={i} from={s.sceneStart} durationInFrames={s.sceneDur}>
          <OffthreadVideo src={file} trimBefore={sourceFrame(s.fromMs)} playbackRate={s.rate} muted style={FILL} />
        </Sequence>
      ))}
      <Sequence from={last.sceneStart + last.sceneDur}>
        <Freeze frame={0}>
          <OffthreadVideo src={file} trimBefore={Math.max(0, sourceFrame(last.toMs) - 1)} muted style={FILL} />
        </Freeze>
      </Sequence>
    </>
  );
};
