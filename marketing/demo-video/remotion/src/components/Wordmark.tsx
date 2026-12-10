import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { CLAMP, COLORS, EASE_OUT, fontFamily } from '../theme';

/** "ChessClimb" assembled letter by letter, then glowing. Original type, no chess.com styling. */
export const Wordmark: React.FC<{ at: number; top?: number; size?: number }> = ({ at, top = 320, size = 180 }) => {
  const frame = useCurrentFrame();
  const glow = interpolate(frame - at, [0, 40], [0, 1], CLAMP);

  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top,
        display: 'flex',
        justifyContent: 'center',
        fontFamily,
        fontWeight: 800,
        fontSize: size,
        lineHeight: 1,
        letterSpacing: '-0.04em',
      }}
    >
      {'ChessClimb'.split('').map((ch, i) => {
        const e = interpolate(frame - (at + i * 2), [0, 18], [0, 1], { ...CLAMP, easing: EASE_OUT });
        return (
          <span
            key={i}
            style={{
              display: 'inline-block',
              color: i < 5 ? COLORS.text : COLORS.accent,
              opacity: e,
              transform: `translateY(${(1 - e) * 60}px) rotate(${(1 - e) * -8}deg)`,
              filter: `blur(${(1 - e) * 10}px)`,
              textShadow: `0 0 ${40 * glow}px rgba(74,222,128,${0.45 * glow})`,
            }}
          >
            {ch}
          </span>
        );
      })}
    </div>
  );
};
