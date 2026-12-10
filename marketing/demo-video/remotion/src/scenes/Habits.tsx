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
const ROWS = ['habitRow0', 'habitRow1', 'habitRow2'];
const DUR = 135;

export const habitsCues = (): Cue[] => [
  { frame: 40, sfx: 'pop', volume: 0.6 },
  { frame: 46, sfx: 'pop', volume: 0.6 },
  { frame: 52, sfx: 'pop', volume: 0.6 },
  { frame: 76, sfx: 'pop', volume: 0.6 },
];

/** Progress page: light-to-dark wipe, then the top habits and the biggest weakness are called out and held. */
export const Habits: React.FC = () => {
  const { manifest } = useFilm();
  const habits = stillBox(manifest, DARK, 'habits');
  const weakness = stillBox(manifest, DARK, 'weakness');
  const keys: CameraKey[] = [
    { frame: 0, zoom: 1 },
    { frame: 22, box: habits, zoom: 1.15 },
    { frame: DUR - 17, box: habits, zoom: 1.15 },
    { frame: DUR, zoom: 1 },
  ];

  return (
    <AbsoluteFill>
      <Stage>
        <VirtualCamera keys={keys}>
          <SplitWipe light={LIGHT} dark={DARK} at={6} duration={24} />
          {ROWS.map((key, i) => (
            <Highlight key={key} box={stillBox(manifest, DARK, key)} at={40 + i * 6} until={128} />
          ))}
          <Highlight box={weakness} at={76} until={128} />
        </VirtualCamera>
      </Stage>
      <Scrim strength={1} />
      <Caption text="Your habits, named." accent="habits," at={4} until={130} />
    </AbsoluteFill>
  );
};
