import React from 'react';
import { AbsoluteFill } from 'remotion';
import { Caption } from '../components/Caption';
import { Highlight } from '../components/Highlight';
import { Scrim } from '../components/Scrim';
import { Stage } from '../components/Stage';
import { SplitWipe } from '../components/SplitWipe';
import { CameraKey, VirtualCamera } from '../components/VirtualCamera';
import type { Cue } from '../audio/cues';
import { useFilm } from '../film/FilmContext';
import { stillBox } from '../manifest/lookup';

const LIGHT = 'progress-light';
const DARK = 'progress-dark';

export const progressCues = (): Cue[] => [
  { frame: 22, sfx: 'pop', volume: 0.6 },
  { frame: 80, sfx: 'pop', volume: 0.6 },
];

/** Progress page: light-to-dark split wipe, then camera settles on the habit trends. */
export const Progress: React.FC = () => {
  const { manifest } = useFilm();
  const chart = stillBox(manifest, DARK, 'chart');
  const habits = stillBox(manifest, DARK, 'habits');
  const keys: CameraKey[] = [
    { frame: 0, zoom: 1 },
    { frame: 24, box: chart, zoom: 1.15 },
    { frame: 74, box: habits, zoom: 1.15 },
    { frame: 120, zoom: 1 },
  ];

  return (
    <AbsoluteFill>
      <Stage>
        <VirtualCamera keys={keys}>
          <SplitWipe light={LIGHT} dark={DARK} at={30} duration={30} />
          <Highlight box={chart} at={22} until={60} />
          <Highlight box={habits} at={80} until={116} />
        </VirtualCamera>
      </Stage>
      <Scrim />
      <Caption text="Watch your habits fade." accent="fade" at={6} until={116} />
    </AbsoluteFill>
  );
};
