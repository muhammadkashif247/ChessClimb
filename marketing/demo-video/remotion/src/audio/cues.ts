import type { ClipEvent } from '../manifest/types';
import { sceneFrameOf, TimedSeg } from '../clips/timeline';

export type SfxName = 'whoosh' | 'click' | 'pop' | 'riser' | 'impact';

/** A sound placed at a frame, relative to the owning scene (or the film for transitions). */
export interface Cue {
  frame: number;
  sfx: SfxName;
  volume?: number;
}

/** A click sound for every recorded click, on the scene timeline (trim- and ramp-aware). */
export const clickCues = (events: ClipEvent[], tl: TimedSeg[], fps: number): Cue[] =>
  events.flatMap((e) => {
    const frame = e.type === 'click' ? sceneFrameOf(tl, e.tMs, fps) : null;
    return frame === null ? [] : [{ frame: Math.round(frame), sfx: 'click' as const, volume: 0.6 }];
  });
