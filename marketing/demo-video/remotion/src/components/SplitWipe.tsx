import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { CLAMP, COLORS, EASE_IN_OUT } from '../theme';
import { Screen } from './Screen';

/** Left-to-right reveal of the dark capture over the light one, with a green edge line. */
export const SplitWipe: React.FC<{ light: string; dark: string; at: number; duration: number }> = ({ light, dark, at, duration }) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, [at, at + duration], [0, 100], { ...CLAMP, easing: EASE_IN_OUT });
  return (
    <>
      <Screen still={light} />
      <AbsoluteFill style={{ clipPath: `inset(0 ${100 - p}% 0 0)` }}>
        <Screen still={dark} />
      </AbsoluteFill>
      <div
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: `${p}%`,
          width: 3,
          background: COLORS.accent,
          boxShadow: `0 0 24px ${COLORS.accent}`,
          opacity: p > 0 && p < 100 ? 1 : 0,
        }}
      />
    </>
  );
};
