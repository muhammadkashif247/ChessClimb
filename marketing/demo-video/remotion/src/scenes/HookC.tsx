import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { Caption } from '../components/Caption';
import { Highlight } from '../components/Highlight';
import { Screen } from '../components/Screen';
import { Stage } from '../components/Stage';
import { CameraKey, VirtualCamera } from '../components/VirtualCamera';
import type { Cue } from '../audio/cues';
import { useFilm } from '../film/FilmContext';
import { habitFact } from '../manifest/facts';
import { must, stillBox } from '../manifest/lookup';
import { CLAMP, COLORS, EASE_OUT, fontFamily } from '../theme';

const PROGRESS = 'progress-dark';
const COUNT_END = 40;
const SLAM = 38;
const CAPTION_AT = 44;
/** Habit name from the capture's facts to the verb phrase in the caption. */
const PHRASE: Record<string, string> = { 'Opening mistake': 'make an opening mistake' };

export const hookCues = (): Cue[] => [
  { frame: 0, sfx: 'click', volume: 0.5 },
  { frame: SLAM, sfx: 'impact', volume: 0.4 },
  { frame: SLAM + 2, sfx: 'pop', volume: 0.6 },
];

/** Black screen, a number counts up to the habit count, then the real Progress row slams in; the camera settles on it. */
export const Hook: React.FC = () => {
  const { manifest } = useFilm();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const habit = habitFact(manifest);
  const phrase = must(PHRASE[habit.name], `caption phrase for ${habit.name}`);
  const row = stillBox(manifest, PROGRESS, habit.key);
  const count = Math.round(interpolate(frame, [0, COUNT_END], [0, habit.games], { ...CLAMP, easing: EASE_OUT }));
  const slam = spring({ frame: Math.max(0, frame - SLAM), fps, config: { damping: 12, stiffness: 200 } });
  const keys: CameraKey[] = [
    { frame: SLAM, box: row, zoom: 2 },
    { frame: SLAM + 26, box: row, zoom: 1.35 },
    { frame: 90, box: row, zoom: 1.35 },
  ];

  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', fontFamily, color: COLORS.text }}>
        <div style={{ fontSize: 420, fontWeight: 800, lineHeight: 1, letterSpacing: '-0.05em' }}>{count}</div>
        <div style={{ fontSize: 44, fontWeight: 600, color: 'rgba(255,255,255,0.7)', opacity: interpolate(frame, [12, 22], [0, 1], CLAMP) }}>
          of your last {habit.of} games
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ opacity: interpolate(frame, [SLAM, SLAM + 2], [0, 1], CLAMP), transform: `scale(${0.92 + 0.08 * slam})` }}>
        <Stage>
          <VirtualCamera keys={keys}>
            <Screen still={PROGRESS} />
            <Highlight box={row} at={SLAM + 6} />
          </VirtualCamera>
        </Stage>
      </AbsoluteFill>
      <Caption text={`You ${phrase}\nin ${habit.games} of ${habit.of} games.\nNow you know.`} accent={String(habit.games)} at={CAPTION_AT} bottom={250} size={72} plate />
    </AbsoluteFill>
  );
};
