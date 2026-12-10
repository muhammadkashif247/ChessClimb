export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  tMs?: number;
}

export interface ClipEvent {
  tMs: number;
  type: 'click' | 'drag' | 'type' | 'appear';
  x: number;
  y: number;
  label?: string;
}

export interface StillEntry {
  file: string;
  boxes: Record<string, Box>;
}

export interface ClipEntry {
  file: string;
  durationMs: number;
  /** Clip time to skip (loading skeleton). */
  startTrimMs?: number;
  events: ClipEvent[];
  boxes: Record<string, Box>;
}

/** Captured facts the films quote (read from the capture run, never typed in). */
export interface Facts {
  habit?: { key: string; name: string; games: number; of: number };
}

/** Contract from marketing/demo-video/STORYBOARD.md. Boxes are CSS px in the 1920x1080 viewport. */
export interface Manifest {
  viewport: { width: number; height: number; scale: number };
  stills: Record<string, StillEntry>;
  clips: Record<string, ClipEntry>;
  facts?: Facts;
}
