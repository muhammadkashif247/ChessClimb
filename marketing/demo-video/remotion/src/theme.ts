import { Easing } from 'remotion';
import { loadFont } from '@remotion/google-fonts/Inter';

export const W = 1920;
export const H = 1080;
export const FPS = 30;

export const COLORS = {
  canvas: '#0b1120',
  accent: '#4ade80',
  text: '#ffffff',
  muted: '#9ca3af',
  edge: '#ffffff14',
} as const;

export const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);
export const EASE_IN_OUT = Easing.bezier(0.65, 0, 0.35, 1);
export const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

export const { fontFamily } = loadFont('normal', { weights: ['500', '800'], subsets: ['latin'] });
