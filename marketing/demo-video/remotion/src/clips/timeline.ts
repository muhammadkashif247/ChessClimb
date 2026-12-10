import type { ClipEntry } from '../manifest/types';

/** A slice of the raw clip (ms, clip time). rate 2.5 plays it 2.5x faster. */
export interface ClipSeg {
  fromMs: number;
  toMs: number;
  rate?: number;
}

export interface TimedSeg extends ClipSeg {
  rate: number;
  /** First scene frame of this slice. */
  sceneStart: number;
  /** Scene frames this slice occupies. */
  sceneDur: number;
}

/** Captures are recorded at 30 fps, matching the composition. */
export const SOURCE_FPS = 30;

/** Default: play from the manifest's startTrimMs (skips loading skeletons) to the end. */
export const clipSegments = (clip: ClipEntry, custom?: ClipSeg[]): ClipSeg[] =>
  custom ?? [{ fromMs: clip.startTrimMs ?? 0, toMs: clip.durationMs }];

/** Whole trimmed clip played so it lasts exactly `sceneFrames` (a data-driven speed ramp). */
export const fitSegs = (clip: ClipEntry, sceneFrames: number, fps: number): ClipSeg[] => {
  const from = clip.startTrimMs ?? 0;
  const span = clip.durationMs - from;
  return [{ fromMs: from, toMs: clip.durationMs, rate: Math.max(0.1, (span * fps) / (1000 * sceneFrames)) }];
};

export const timeline = (segs: ClipSeg[], fps: number): TimedSeg[] => {
  let at = 0;
  return segs.map((s) => {
    const rate = s.rate ?? 1;
    const sceneDur = Math.round(((s.toMs - s.fromMs) * fps) / 1000 / rate);
    const seg = { ...s, rate, sceneStart: at, sceneDur };
    at += sceneDur;
    return seg;
  });
};

/**
 * Scene frame for a raw clip time. null before the first kept frame (drop it).
 * Past the last slice it holds the final frame, matching the freeze.
 */
export const sceneFrameOf = (tl: TimedSeg[], ms: number, fps: number): number | null => {
  const first = tl[0];
  if (!first || ms < first.fromMs) return null;
  for (const s of tl) {
    if (ms < s.toMs) return s.sceneStart + Math.round(((ms - s.fromMs) * fps) / 1000 / s.rate);
  }
  const last = tl[tl.length - 1];
  return last.sceneStart + last.sceneDur;
};

/** Scene frame of a manifest box's appearance (its tMs in raw clip time). */
export const boxFrame = (tl: TimedSeg[], box: { tMs?: number }, fps: number): number => sceneFrameOf(tl, box.tMs ?? 0, fps) ?? 0;
