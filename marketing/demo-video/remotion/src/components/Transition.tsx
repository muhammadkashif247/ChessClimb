import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { CLAMP, COLORS, EASE_IN_OUT } from '../theme';

interface Props {
  /** Absolute frame of the cut. The cut happens under the peak of the transition. */
  at: number;
  duration?: number;
  kind: 'zoom' | 'blur' | 'wipe';
}

/** Overlay that hides a hard cut: zoom-through punch, blur dissolve, or a light wipe bar. */
export const Transition: React.FC<Props> = ({ at, duration = 16, kind }) => {
  const frame = useCurrentFrame();
  const half = duration / 2;
  const env = interpolate(frame, [at - half, at, at + half], [0, 1, 0], CLAMP);
  if (env <= 0) return null;

  if (kind === 'wipe') {
    const x = interpolate(frame, [at - half, at + half], [-110, 110], { ...CLAMP, easing: EASE_IN_OUT });
    return (
      <AbsoluteFill
        style={{
          background: COLORS.canvas,
          transform: `translateX(${x}%)`,
          boxShadow: '12px 0 30px rgba(74,222,128,0.35)',
        }}
      />
    );
  }

  return (
    <AbsoluteFill
      style={{
        backdropFilter: `blur(${env * (kind === 'zoom' ? 22 : 40)}px)`,
        WebkitBackdropFilter: `blur(${env * (kind === 'zoom' ? 22 : 40)}px)`,
        transform: kind === 'zoom' ? `scale(${1 + env * 0.06})` : undefined,
        background: `rgba(11,17,32,${env * 0.35})`,
        opacity: env,
      }}
    />
  );
};
