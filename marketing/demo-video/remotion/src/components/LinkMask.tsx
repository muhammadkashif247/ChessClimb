import React from 'react';

interface Props {
  left?: number;
  top?: number;
  width?: number;
  height?: number;
  /** Must match the captured background behind the link. */
  color?: string;
}

/**
 * Hides the app's "View on chess.com" link. Stage px, measured on the 1920x1080 capture.
 * Defaults fit the dark review/assistant clips; the light review still needs its own box and colour.
 */
export const LinkMask: React.FC<Props> = ({ left = 1296, top = 32, width = 184, height = 42, color = '#0b1121' }) => (
  <div
    style={{
      position: 'absolute',
      left,
      top,
      width,
      height,
      borderRadius: 6,
      background: color,
      pointerEvents: 'none',
    }}
  />
);
