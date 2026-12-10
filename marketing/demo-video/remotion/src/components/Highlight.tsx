import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Box } from '../manifest/types';
import { CLAMP, COLORS } from '../theme';

interface Props {
  box: Box;
  /** Local frame the outline pops in. */
  at: number;
  /** Local frame the outline starts fading out. */
  until?: number;
  /** Dim everything outside the box to 55%. */
  dim?: boolean;
  color?: string;
}

/** Animated outline with a glow around a real element box; optional spotlight dim. */
export const Highlight: React.FC<Props> = ({ box, at, until, dim = false, color = COLORS.accent }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame - at;
  const p = spring({ frame: Math.max(0, t), fps, config: { damping: 18, stiffness: 180 } });
  const fadeIn = interpolate(t, [0, 8], [0, 1], CLAMP);
  const fadeOut = until === undefined ? 1 : interpolate(frame, [until, until + 10], [1, 0], CLAMP);
  const pad = 10;

  return (
    <div
      style={{
        position: 'absolute',
        left: box.x - pad,
        top: box.y - pad,
        width: box.w + pad * 2,
        height: box.h + pad * 2,
        borderRadius: 14,
        border: `2px solid ${color}`,
        boxShadow: `0 0 28px ${color}88, 0 0 0 9999px rgba(5,8,15,${dim ? 0.55 : 0})`,
        opacity: fadeIn * fadeOut,
        transform: `scale(${1.04 - 0.04 * p})`,
        pointerEvents: 'none',
      }}
    />
  );
};
