import React from 'react';
import { AbsoluteFill } from 'remotion';

/** Bottom gradient so captions stay legible over bright captured UI. */
export const Scrim: React.FC<{ strength?: number }> = ({ strength = 0.9 }) => (
  <AbsoluteFill
    style={{
      background: `linear-gradient(to top, rgba(11,17,32,${strength}) 0%, rgba(11,17,32,0) 42%)`,
      pointerEvents: 'none',
    }}
  />
);
