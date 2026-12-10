import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { CLAMP, COLORS } from '../theme';
import { CursorPoint, cursorAt } from './cursor-path';

/** macOS-style arrow that travels the path, presses on clicks and shows a ripple. */
export const Cursor: React.FC<{ path: CursorPoint[] }> = ({ path }) => {
  const frame = useCurrentFrame();
  const pos = cursorAt(path, frame);
  if (!pos) return null;
  const clicks = path.filter((p) => p.click && frame >= p.frame && frame < p.frame + 20);
  const pressed = clicks.some((c) => frame - c.frame < 6);

  return (
    <>
      {clicks.map((c) => {
        const d = frame - c.frame;
        const r = interpolate(d, [0, 20], [6, 70], CLAMP);
        const o = interpolate(d, [0, 20], [0.8, 0], CLAMP);
        return (
          <div
            key={c.frame}
            style={{
              position: 'absolute',
              left: c.x - r,
              top: c.y - r,
              width: r * 2,
              height: r * 2,
              borderRadius: '50%',
              border: `3px solid ${COLORS.accent}`,
              opacity: o,
              pointerEvents: 'none',
            }}
          />
        );
      })}
      <svg
        viewBox="0 0 24 24"
        style={{
          position: 'absolute',
          left: pos.x,
          top: pos.y,
          width: 36,
          height: 36,
          transform: `scale(${pressed ? 0.85 : 1})`,
          transformOrigin: '0 0',
          filter: 'drop-shadow(0 4px 6px rgba(0,0,0,0.5))',
          pointerEvents: 'none',
        }}
      >
        <path
          d="M4 2 L4 19 L8.5 14.8 L11.4 21.5 L14.2 20.3 L11.3 13.7 L17.5 13.7 Z"
          fill="#ffffff"
          stroke="#0b1120"
          strokeWidth={1.2}
          strokeLinejoin="round"
        />
      </svg>
    </>
  );
};
