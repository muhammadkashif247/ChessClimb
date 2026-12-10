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
import { clipSegments, timeline } from '../clips/timeline';
import { clickCues, Cue } from '../audio/cues';
import { useFilm } from '../film/FilmContext';
import { clipBox, must } from '../manifest/lookup';
import type { Manifest } from '../manifest/types';
import { FPS } from '../theme';

const CLIP = 'puzzle';

export const puzzlesCues = (m: Manifest): Cue[] => {
  const clip = must(m.clips[CLIP], CLIP);
  return [...clickCues(clip.events, timeline(clipSegments(clip), FPS), FPS), { frame: 114, sfx: 'pop', volume: 0.6 }];
};

/** Live puzzle clip: the solving drag is followed by the cursor; the Solved state is highlighted. */
export const Puzzles: React.FC = () => {
  const { manifest } = useFilm();
  const clip = must(manifest.clips[CLIP], CLIP);
  const tl = timeline(clipSegments(clip), FPS);
  const board = clipBox(manifest, CLIP, 'board');
  const status = clipBox(manifest, CLIP, 'status');
  const keys: CameraKey[] = [
    { frame: 0, zoom: 1 },
    { frame: 30, box: board, zoom: 1.2 },
    { frame: 110, box: status, zoom: 1.25 },
    { frame: 150, zoom: 1 },
  ];

  return (
    <AbsoluteFill>
      <Stage>
        <VirtualCamera keys={keys}>
          <Screen clip={CLIP} />
          <Highlight box={status} at={114} />
          <Cursor path={cursorPathFromEvents(clip.events, tl, FPS)} />
        </VirtualCamera>
      </Stage>
      <Scrim />
      <Caption text="Train on your own mistakes." accent="own" at={6} until={74} />
    </AbsoluteFill>
  );
};
