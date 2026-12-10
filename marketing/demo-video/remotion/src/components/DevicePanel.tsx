import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { COLORS, CLAMP, EASE_OUT } from '../theme';
import { Stage } from './Stage';

interface Props {
  /** Panel width in px; height is 16:9. */
  width: number;
  /** Start tilt in degrees (clamped to 6); springs to flat from `enterAt`. */
  tiltX?: number;
  tiltY?: number;
  enterAt?: number;
  children: React.ReactNode;
}

/** Rounded device frame with shadow, hairline border and a spring 3D tilt that settles flat. */
export const DevicePanel: React.FC<Props> = ({ width, tiltX = 0, tiltY = 0, enterAt = 0, children }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = Math.max(0, frame - enterAt);
  const p = spring({ frame: t, fps, config: { damping: 200 } });
  const clampTilt = (deg: number) => Math.max(-6, Math.min(6, deg)) * (1 - p);
  const lift = (1 - p) * 60;
  const opacity = interpolate(frame - enterAt, [0, 14], [0, 1], { ...CLAMP, easing: EASE_OUT });

  return (
    <div style={{ width, height: (width * 9) / 16, perspective: 1600, opacity }}>
      <div
        style={{
          position: 'relative',
          width,
          height: (width * 9) / 16,
          borderRadius: 24,
          overflow: 'hidden',
          border: `1px solid ${COLORS.edge}`,
          boxShadow: '0 50px 120px rgba(0,0,0,0.55), 0 12px 30px rgba(0,0,0,0.35)',
          background: COLORS.canvas,
          transform: `translateY(${lift}px) rotateX(${clampTilt(tiltX)}deg) rotateY(${clampTilt(tiltY)}deg)`,
        }}
      >
        <Stage width={width}>{children}</Stage>
      </div>
    </div>
  );
};
