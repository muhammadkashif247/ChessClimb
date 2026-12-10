import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { Caption } from '../components/Caption';
import { Highlight } from '../components/Highlight';
import { Scrim } from '../components/Scrim';
import { Screen } from '../components/Screen';
import { Stage } from '../components/Stage';
import { CameraKey, VirtualCamera } from '../components/VirtualCamera';
import type { Cue } from '../audio/cues';
import { useFilm } from '../film/FilmContext';
import { stillBox } from '../manifest/lookup';
import { CLAMP } from '../theme';

const LIST = 'lessons-dark';
const LESSON = 'lesson-dark';
const CUT = 60;

export const lessonsCues = (): Cue[] => [
  { frame: 30, sfx: 'pop', volume: 0.6 },
  { frame: CUT, sfx: 'whoosh', volume: 0.4 },
  { frame: 84, sfx: 'pop', volume: 0.6 },
];

/** Lessons list opens a lesson page, the camera follows the first lesson and then its title. */
export const Lessons: React.FC = () => {
  const { manifest } = useFilm();
  const frame = useCurrentFrame();
  const first = stillBox(manifest, LIST, 'firstLesson');
  const title = stillBox(manifest, LESSON, 'title');
  const show = interpolate(frame, [CUT, CUT + 8], [0, 1], CLAMP);
  const keys: CameraKey[] = [
    { frame: 0, zoom: 1 },
    { frame: 18, box: first, zoom: 1.4 },
    { frame: CUT, box: first, zoom: 1.4 },
    { frame: 84, box: title, zoom: 1.25 },
    { frame: 120, box: title, zoom: 1.25 },
  ];

  return (
    <AbsoluteFill>
      <Stage>
        <VirtualCamera keys={keys}>
          <AbsoluteFill style={{ opacity: 1 - show }}>
            <Screen still={LIST} />
            <Highlight box={first} at={30} until={CUT} />
          </AbsoluteFill>
          <AbsoluteFill style={{ opacity: show }}>
            <Screen still={LESSON} />
            <Highlight box={title} at={84} until={116} />
          </AbsoluteFill>
        </VirtualCamera>
      </Stage>
      <Scrim />
      <Caption text="Lessons for your weak spots." accent="weak" at={4} until={114} />
    </AbsoluteFill>
  );
};
