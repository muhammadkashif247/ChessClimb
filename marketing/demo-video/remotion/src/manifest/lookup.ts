import { staticFile } from 'remotion';
import type { Box, Manifest } from './types';

export const captureUrl = (file: string): string => staticFile(`capture/${file}`);

export function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`manifest: missing ${what}`);
  return value;
}

export const stillBox = (m: Manifest, still: string, key: string): Box =>
  must(must(m.stills[still], `still ${still}`).boxes[key], `box ${still}.${key}`);

export const clipBox = (m: Manifest, clip: string, key: string): Box =>
  must(must(m.clips[clip], `clip ${clip}`).boxes[key], `box ${clip}.${key}`);

export const center = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
