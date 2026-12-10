import React from 'react';
import { AbsoluteFill } from 'remotion';
import { Caption } from '../components/Caption';
import { Highlight } from '../components/Highlight';
import { Scrim } from '../components/Scrim';
import { Screen } from '../components/Screen';
import { Stage } from '../components/Stage';
import { CameraKey, VirtualCamera } from '../components/VirtualCamera';
import type { Cue } from '../audio/cues';
import { useFilm } from '../film/FilmContext';
import { clipBox } from '../manifest/lookup';
import type { Manifest } from '../manifest/types';
import { FPS } from '../theme';
import { ClipSeg } from '../clips/timeline';

const CLIP = 'games';
/** Raw clip 524 ms to 2250 ms plays at 1x (52 frames); the clip then freezes on that frame, where the first row sits in its box. */
const SEGS: ClipSeg[] = [{ fromMs: 524, toMs: 2250 }];
const FREEZE_AT = Math.round(((2250 - 524) * FPS) / 1000);
const DUR = 105;

export const gamesCues = (): Cue[] => [{ frame: FREEZE_AT, sfx: 'pop', volume: 0.5 }];

/** Games tab: the list scans in, then the first game row is held on a frozen frame. */
export const Games: React.FC = () => {
  const { manifest } = useFilm();
  const row = clipBox(manifest, CLIP, 'firstRow');
  const list = clipBox(manifest, CLIP, 'list');
  const keys: CameraKey[] = [
    { frame: 0, zoom: 1 },
    { frame: FREEZE_AT, box: list, zoom: 1.1 },
    { frame: DUR, box: list, zoom: 1.1 },
  ];

  return (
    <AbsoluteFill>
      <Stage>
        <VirtualCamera keys={keys}>
          <Screen clip={CLIP} segs={SEGS} />
          <Highlight box={row} at={FREEZE_AT} />
        </VirtualCamera>
      </Stage>
      <Scrim strength={1} />
      <Caption text="Every game, one tap away." accent="one" at={6} until={DUR - 6} plate />
    </AbsoluteFill>
  );
};
