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
import { fitSegs, sceneFrameOf, timeline } from '../clips/timeline';
import { clickCues, Cue } from '../audio/cues';
import { useFilm } from '../film/FilmContext';
import { clipBox, must } from '../manifest/lookup';
import type { Manifest } from '../manifest/types';
import { FPS } from '../theme';

const CLIP = 'puzzle';
const DUR = 135;

/** The whole trimmed clip fitted into the scene; the solving click (last event) marks the Solved state. */
const solvedAt = (m: Manifest): number => {
  const clip = must(m.clips[CLIP], CLIP);
  const tl = timeline(fitSegs(clip, DUR, FPS), FPS);
  const last = clip.events[clip.events.length - 1];
  return sceneFrameOf(tl, last.tMs, FPS) ?? DUR - 15;
};

export const puzzlesCues = (m: Manifest): Cue[] => {
  const clip = must(m.clips[CLIP], CLIP);
  return [...clickCues(clip.events, timeline(fitSegs(clip, DUR, FPS), FPS), FPS), { frame: solvedAt(m), sfx: 'pop', volume: 0.6 }];
};

/** Live puzzle clip, fitted to the scene: the solving drag is followed by the cursor; the Solved state is highlighted. */
export const Puzzles: React.FC = () => {
  const { manifest } = useFilm();
  const clip = must(manifest.clips[CLIP], CLIP);
  const segs = fitSegs(clip, DUR, FPS);
  const tl = timeline(segs, FPS);
  const board = clipBox(manifest, CLIP, 'board');
  const status = clipBox(manifest, CLIP, 'status');
  const solved = solvedAt(manifest);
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
          <Screen clip={CLIP} segs={segs} />
          <Highlight box={status} at={solved} />
          <Cursor path={cursorPathFromEvents(clip.events, tl, FPS)} />
        </VirtualCamera>
      </Stage>
      <Scrim />
      <Caption text="Train on your own mistakes." accent="own" at={6} until={DUR - 6} />
    </AbsoluteFill>
  );
};
