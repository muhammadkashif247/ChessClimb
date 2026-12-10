import React from 'react';
import { H, W } from '../theme';

/** Lays out content in the 1920x1080 app viewport and scales it to `width`. Coordinates stay in viewport px. */
export const Stage: React.FC<{ width?: number; children: React.ReactNode }> = ({ width = W, children }) => (
  <div
    style={{
      position: 'absolute',
      left: 0,
      top: 0,
      width: W,
      height: H,
      transform: `scale(${width / W})`,
      transformOrigin: '0 0',
    }}
  >
    {children}
  </div>
);
