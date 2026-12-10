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
  /** Outline offset outside the box, px. Keep small so it never covers neighbouring text. */
  pad?: number;
  color?: string;
}

/** Animated outline hugging a manifest box; optional spotlight dim. */
export const Highlight: React.FC<Props> = ({ box, at, until, dim = false, pad = 4, color = COLORS.accent }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame - at;
  const p = spring({ frame: Math.max(0, t), fps, config: { damping: 18, stiffness: 180 } });
  const fadeIn = interpolate(t, [0, 8], [0, 1], CLAMP);
  const fadeOut = until === undefined ? 1 : interpolate(frame, [until, until + 10], [1, 0], CLAMP);

  return (
    <div
      style={{
        position: 'absolute',
        left: box.x - pad,
        top: box.y - pad,
        width: box.w + pad * 2,
        height: box.h + pad * 2,
        borderRadius: 8,
        border: `2px solid ${color}`,
        boxShadow: `0 0 16px ${color}77, 0 0 0 9999px rgba(5,8,15,${dim ? 0.55 : 0})`,
        opacity: fadeIn * fadeOut,
        transform: `scale(${1.04 - 0.04 * p})`,
        pointerEvents: 'none',
      }}
    />
  );
};
