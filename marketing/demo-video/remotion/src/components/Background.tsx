import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { COLORS, H, W } from '../theme';

const glow = (color: string, x: number, y: number, size: number): React.CSSProperties => ({
  position: 'absolute',
  left: x - size / 2,
  top: y - size / 2,
  width: size,
  height: size,
  borderRadius: '50%',
  background: `radial-gradient(circle, ${color} 0%, transparent 65%)`,
});

/** Near-black canvas with two slow-drifting radial glows. */
export const Background: React.FC = () => {
  const t = useCurrentFrame() / 240;
  return (
    <AbsoluteFill style={{ background: COLORS.canvas, overflow: 'hidden' }}>
      <div style={glow('rgba(74,222,128,0.16)', W * 0.3 + Math.sin(t) * 140, H * 0.35 + Math.cos(t * 0.7) * 90, 1300)} />
      <div style={glow('rgba(59,130,246,0.14)', W * 0.72 + Math.cos(t * 0.8) * 120, H * 0.7 + Math.sin(t * 0.6) * 80, 1200)} />
    </AbsoluteFill>
  );
};
