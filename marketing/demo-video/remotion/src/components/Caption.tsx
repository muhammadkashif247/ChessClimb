import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { CLAMP, COLORS, EASE_OUT, fontFamily } from '../theme';

interface Props {
  text: string;
  /** One word to render in the accent green (matched ignoring case and punctuation). */
  accent?: string;
  /** Sub-caption style: 40 px, weight 500, muted grey. */
  sub?: boolean;
  /** Local frame the first word starts rising. Each word follows 3 frames later. */
  at: number;
  /** Local frame the caption starts fading out. */
  until?: number;
  /** Distance from the bottom edge in px. */
  bottom?: number;
  size?: number;
}

const norm = (s: string) => s.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();

/** Kinetic caption: words rise and un-blur one by one. */
export const Caption: React.FC<Props> = ({ text, accent, sub = false, at, until, bottom = 110, size }) => {
  const frame = useCurrentFrame();
  const exit = until === undefined ? 1 : interpolate(frame, [until - 10, until], [1, 0], CLAMP);
  const words = text.split(/\s+/);

  return (
    <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: bottom, opacity: exit, pointerEvents: 'none' }}>
      <div
        style={{
          maxWidth: 1600,
          textAlign: 'center',
          fontFamily,
          fontWeight: sub ? 500 : 800,
          fontSize: size ?? (sub ? 40 : 100),
          lineHeight: 1.08,
          letterSpacing: '-0.03em',
          color: sub ? COLORS.muted : COLORS.text,
          textShadow: '0 6px 40px rgba(0,0,0,0.6)',
        }}
      >
        {words.map((w, i) => {
          const t = frame - (at + i * 3);
          const y = interpolate(t, [0, 14], [sub ? 20 : 44, 0], { ...CLAMP, easing: EASE_OUT });
          const blur = interpolate(t, [0, 12], [12, 0], { ...CLAMP, easing: EASE_OUT });
          const opacity = interpolate(t, [0, 6], [0, 1], CLAMP);
          const isAccent = accent !== undefined && norm(w) === norm(accent);
          return (
            <span
              key={i}
              style={{
                display: 'inline-block',
                marginRight: '0.22em',
                transform: `translateY(${y}px)`,
                filter: `blur(${blur}px)`,
                opacity,
                color: isAccent ? COLORS.accent : undefined,
              }}
            >
              {w}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
