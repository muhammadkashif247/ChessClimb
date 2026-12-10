import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import type { Box } from '../manifest/types';
import { center } from '../manifest/lookup';
import { CLAMP, EASE_OUT, H, W } from '../theme';

/** Camera target at a frame. Without `box`, zooms around the viewport centre. */
export interface CameraKey {
  frame: number;
  box?: Box;
  zoom?: number;
}

const toView = (k: CameraKey) => {
  const z = Math.max(1, k.zoom ?? 1);
  const c = k.box ? center(k.box) : { x: W / 2, y: H / 2 };
  // Clamp so the zoomed frame never shows its own edges.
  const x = Math.min(0, Math.max(W * (1 - z), W / 2 - c.x * z));
  const y = Math.min(0, Math.max(H * (1 - z), H / 2 - c.y * z));
  return { s: z, x, y };
};

/** Scale + translate over the 1920x1080 stage: focuses boxes, pans between them. Children move with it. */
export const VirtualCamera: React.FC<{ keys: CameraKey[]; children: React.ReactNode }> = ({ keys, children }) => {
  const frame = useCurrentFrame();
  // interpolate needs at least two strictly increasing inputs.
  const ks = keys.length === 1 ? [keys[0], { ...keys[0], frame: keys[0].frame + 1 }] : keys;
  const views = ks.map(toView);
  const input = ks.map((k) => k.frame);
  const opts = { ...CLAMP, easing: EASE_OUT };
  const s = interpolate(frame, input, views.map((v) => v.s), opts);
  const x = interpolate(frame, input, views.map((v) => v.x), opts);
  const y = interpolate(frame, input, views.map((v) => v.y), opts);

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        transformOrigin: '0 0',
        transform: `translate(${x}px, ${y}px) scale(${s})`,
      }}
    >
      {children}
    </div>
  );
};
