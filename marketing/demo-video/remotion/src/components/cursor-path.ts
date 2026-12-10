import { Easing } from 'remotion';
import type { ClipEvent } from '../manifest/types';
import { sceneFrameOf, TimedSeg } from '../clips/timeline';

export interface CursorPoint {
  frame: number;
  x: number;
  y: number;
  click?: boolean;
}

const ease = Easing.bezier(0.45, 0, 0.2, 1);

/** Cursor position at a frame: eased quadratic bezier between consecutive points. */
export const cursorAt = (path: CursorPoint[], frame: number): { x: number; y: number } | null => {
  if (path.length === 0) return null;
  if (frame <= path[0].frame) return { x: path[0].x, y: path[0].y };
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    if (frame <= b.frame) {
      const t = ease(Math.min(1, (frame - a.frame) / Math.max(1, b.frame - a.frame)));
      // Control point bows the path sideways so moves read as a natural arc.
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const cx = (a.x + b.x) / 2 - dy * 0.18;
      const cy = (a.y + b.y) / 2 + dx * 0.18;
      const u = 1 - t;
      return {
        x: u * u * a.x + 2 * u * t * cx + t * t * b.x,
        y: u * u * a.y + 2 * u * t * cy + t * t * b.y,
      };
    }
  }
  const last = path[path.length - 1];
  return { x: last.x, y: last.y };
};

/** Turns recorded clip clicks and drags into cursor points on the scene timeline; events outside the kept footage are dropped. */
export const cursorPathFromEvents = (events: ClipEvent[], tl: TimedSeg[], fps: number): CursorPoint[] =>
  events
    .filter((e) => e.type === 'click' || e.type === 'drag')
    .flatMap((e) => {
      const frame = sceneFrameOf(tl, e.tMs, fps);
      return frame === null ? [] : [{ frame, x: e.x, y: e.y, click: e.type === 'click' }];
    });
