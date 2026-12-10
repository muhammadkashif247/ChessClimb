import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import { Caption } from '../components/Caption';
import { Screen } from '../components/Screen';
import { VirtualCamera } from '../components/VirtualCamera';
import type { Cue } from '../audio/cues';
import type { ClipSeg } from '../clips/timeline';
import type { Box } from '../manifest/types';
import { FPS } from '../theme';

/** Four quick live shots, one word each, cut on the beat (52 frames each). Windows are raw clip ms (no extra trim offset). */
const SHOT = 52;
interface Shot {
  clip: string;
  word: string;
  fromMs: number;
  toMs: number;
  /** Camera framing in stage px (board and side panel). */
  box?: Box;
  /** Scale the whole screen from its top-left and shift it up, so the page stays full-bleed (no edge in frame). */
  fit?: { scale: number; y: number };
  /** Caption plate placed this many px from the top instead of the bottom band. */
  captionTop?: number;
}
const SHOTS: Shot[] = [
  { clip: 'openings', word: 'Openings.', fromMs: 3000, toMs: 4300, fit: { scale: 1.3, y: -324 }, captionTop: 300 }, // puzzle found (3073), d5-d4 drag (3512)
  { clip: 'endgames', word: 'Endgames.', fromMs: 3800, toMs: 5600, box: { x: 500, y: 130, w: 1200, h: 675 } }, // h8-a8 move (~4.3 s), reply (~5.0 s)
  { clip: 'rush', word: 'Timed puzzles.', fromMs: 1800, toMs: 3400 }, // clock running (1891), c6-c1 solve (3232)
  { clip: 'play', word: 'Play the computer.', fromMs: 3600, toMs: 5600 }, // e2-e4 (3872), computer reply (5415)
];

export const andMoreCues = (): Cue[] => SHOTS.map((_, i) => ({ frame: i * SHOT, sfx: 'pop' as const, volume: 0.5 }));

/** Source frames map onto SHOT output frames: rate = source frames / SHOT. */
const shotSegs = (fromMs: number, toMs: number): ClipSeg[] => [{ fromMs, toMs, rate: ((toMs - fromMs) * FPS) / 1000 / SHOT }];

const ShotScreen: React.FC<{ s: Shot }> = ({ s }) => {
  const screen = <Screen clip={s.clip} segs={shotSegs(s.fromMs, s.toMs)} />;
  const framed = s.box ? (
    <VirtualCamera keys={[{ frame: 0, box: s.box }]}>{screen}</VirtualCamera>
  ) : (
    screen
  );
  if (!s.fit) return framed;
  const { scale, y } = s.fit;
  // Scaled from the top-left, then shifted: the page bottom lands on the frame bottom, so no seam shows.
  return (
    <AbsoluteFill style={{ transform: `translateY(${y}px) scale(${scale})`, transformOrigin: '0 0' }}>{framed}</AbsoluteFill>
  );
};

/** "And more" montage: four live shots, each with its key moment, captioned with one word or phrase. */
export const AndMore: React.FC = () => (
  <AbsoluteFill>
    {SHOTS.map((s, i) => (
      <Sequence key={s.clip} from={i * SHOT} durationInFrames={SHOT}>
        <AbsoluteFill>
          <ShotScreen s={s} />
          {s.captionTop ? (
            <AbsoluteFill style={{ height: s.captionTop }}>
              <Caption text={s.word} at={6} until={SHOT - 4} bottom={110} plate />
            </AbsoluteFill>
          ) : (
            <Caption text={s.word} at={6} until={SHOT - 4} bottom={110} plate />
          )}
        </AbsoluteFill>
      </Sequence>
    ))}
  </AbsoluteFill>
);
