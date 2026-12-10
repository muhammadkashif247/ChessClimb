import React from 'react';

/** Hides the app's "View on chess.com" link (stage px, measured on the 1920x1080 capture). Sits inside the camera, so it moves with the frame. */
export const LinkMask: React.FC = () => (
  <div
    style={{
      position: 'absolute',
      left: 1296,
      top: 32,
      width: 184,
      height: 42,
      borderRadius: 6,
      background: '#0b1121',
      pointerEvents: 'none',
    }}
  />
);
