import React from 'react';
import { AbsoluteFill } from 'remotion';
import { Caption } from '../components/Caption';
import { Cursor } from '../components/Cursor';
import { cursorPathFromEvents } from '../components/cursor-path';
import { Highlight } from '../components/Highlight';
import { Scrim } from '../components/Scrim';
import { Screen } from '../components/Screen';
import { Stage } from '../components/Stage';
import { CameraKey, VirtualCamera } from '../components/VirtualCamera';
import { ClipSeg, sceneFrameOf, timeline } from '../clips/timeline';
import { clickCues, Cue } from '../audio/cues';
import { useFilm } from '../film/FilmContext';
import { clipBox, must } from '../manifest/lookup';
import type { ClipEntry, Manifest } from '../manifest/types';
import { FPS } from '../theme';

const CLIP = 'puzzle';
const DUR = 180;

/** The full solve at 1x from the trimmed start; the clip's last frame (Solved!) holds to the end of the scene. */
const segs = (clip: ClipEntry): ClipSeg[] => [{ fromMs: clip.startTrimMs ?? 0, toMs: clip.durationMs }];
const solvedAt = (clip: ClipEntry): number => {
  const e = must(clip.events.find((ev) => ev.label === 'Solved!'), 'clip event Solved!');
  return sceneFrameOf(timeline(segs(clip), FPS), e.tMs, FPS) ?? DUR - 15;
};

export const puzzlesCues = (m: Manifest): Cue[] => {
  const clip = must(m.clips[CLIP], CLIP);
  return [
    ...clickCues(clip.events, timeline(segs(clip), FPS), FPS),
    { frame: solvedAt(clip), sfx: 'pop', volume: 0.6 },
  ];
};

/** Live puzzle solve: the solving drag is followed by the cursor; "Solved!" is highlighted and held. */
export const Puzzles: React.FC = () => {
  const { manifest } = useFilm();
  const clip = must(manifest.clips[CLIP], CLIP);
  const tl = timeline(segs(clip), FPS);
  const board = clipBox(manifest, CLIP, 'board');
  const status = clipBox(manifest, CLIP, 'status');
  const solved = solvedAt(clip);
  const keys: CameraKey[] = [
    { frame: 0, zoom: 1 },
    { frame: 24, box: board, zoom: 1.2 },
    { frame: solved - 10, box: status, zoom: 1.25 },
    { frame: DUR, box: status, zoom: 1.25 },
  ];

  return (
    <AbsoluteFill>
      <Stage>
        <VirtualCamera keys={keys}>
          <Screen clip={CLIP} segs={segs(clip)} />
          <Highlight box={status} at={solved} />
          <Cursor path={cursorPathFromEvents(clip.events, tl, FPS)} />
        </VirtualCamera>
      </Stage>
      <Scrim strength={1} />
      <Caption text="Train on your own mistakes." accent="own" at={6} until={DUR - 6} plate />
    </AbsoluteFill>
  );
};
