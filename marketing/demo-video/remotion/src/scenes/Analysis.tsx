import React from 'react';
import { AbsoluteFill } from 'remotion';
import { Caption } from '../components/Caption';
import { Highlight } from '../components/Highlight';
import { Scrim } from '../components/Scrim';
import { Screen } from '../components/Screen';
import { Stage } from '../components/Stage';
import { CameraKey, VirtualCamera } from '../components/VirtualCamera';
import { clickCues, Cue } from '../audio/cues';
import { ClipSeg, sceneFrameOf, timeline } from '../clips/timeline';
import { useFilm } from '../film/FilmContext';
import { clipBox, must } from '../manifest/lookup';
import type { ClipEntry, Manifest } from '../manifest/types';
import { FPS } from '../theme';

const CLIP = 'analysis';
/** The analyser run (trim to just past "All 100 games analysed.") fits RUN frames; the finished state holds to the end. */
const RUN = 120;
const DUR = 165;
const FINISHED = 'All 100 games analysed.';
const HOLD_MS = 50;

const finishedMs = (clip: ClipEntry): number => {
  const e = clip.events.find((ev) => ev.label === FINISHED);
  return must(e, `clip event ${FINISHED}`).tMs;
};
/** Speed ramp: the whole run, trimmed, played so it lasts exactly RUN frames; the last frame is the finished state. */
const segs = (clip: ClipEntry): ClipSeg[] => {
  const from = clip.startTrimMs ?? 0;
  const to = finishedMs(clip) + HOLD_MS;
  return [{ fromMs: from, toMs: to, rate: ((to - from) * FPS) / 1000 / RUN }];
};

export const analysisCues = (m: Manifest): Cue[] => {
  const clip = must(m.clips[CLIP], CLIP);
  return [
    ...clickCues(clip.events, timeline(segs(clip), FPS), FPS),
    { frame: RUN, sfx: 'pop', volume: 0.6 },
  ];
};

/** Fresh account sync and the analyser: the counter climbs and the run ends on "All 100 games analysed.". */
export const Analysis: React.FC = () => {
  const { manifest } = useFilm();
  const clip = must(manifest.clips[CLIP], CLIP);
  const panel = clipBox(manifest, CLIP, 'panel');
  const counter = clipBox(manifest, CLIP, 'counter');
  const doneAt = sceneFrameOf(timeline(segs(clip), FPS), finishedMs(clip), FPS) ?? RUN;
  const keys: CameraKey[] = [
    { frame: 0, zoom: 1 },
    { frame: 30, box: panel, zoom: 1.35 },
    { frame: DUR, box: panel, zoom: 1.35 },
  ];

  return (
    <AbsoluteFill>
      <Stage>
        <VirtualCamera keys={keys}>
          <Screen clip={CLIP} segs={segs(clip)} />
          <Highlight box={counter} at={doneAt} />
        </VirtualCamera>
      </Stage>
      <Scrim strength={1} />
      <Caption text="Your last 100 games." accent="100" at={6} until={80} plate />
      <Caption text="Analysed in your browser." accent="browser" at={84} until={DUR} plate />
    </AbsoluteFill>
  );
};
