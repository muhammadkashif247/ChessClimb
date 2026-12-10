import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { Caption } from '../components/Caption';
import { DevicePanel } from '../components/DevicePanel';
import { Screen } from '../components/Screen';
import { Wordmark } from '../components/Wordmark';
import type { Cue } from '../audio/cues';
import { CLAMP, EASE_IN_OUT, EASE_OUT, H, W } from '../theme';

const CARD_W = 1000;
// Three captures start huge and bright, settle into a montage, then fly back into depth.
const CARDS = [
  { still: 'today-dark', x: -480, ry: 18 },
  { still: 'games-dark', x: 0, ry: 0 },
  { still: 'progress-dark', x: 480, ry: -18 },
];

/** Music impact lands on this cut (frame 1110 = 37.0 s). */
export const ctaCues = (): Cue[] => [
  { frame: 0, sfx: 'impact', volume: 0.2 },
  { frame: 84, sfx: 'pop', volume: 0.5 },
];

const Card: React.FC<{ still: string; x: number; ry: number; i: number }> = ({ still, x, ry, i }) => {
  const frame = useCurrentFrame();
  const settle = interpolate(frame, [0, 20], [0, 1], { ...CLAMP, easing: EASE_OUT });
  const fly = interpolate(frame, [56 + i * 3, 96 + i * 3], [0, 1], { ...CLAMP, easing: EASE_IN_OUT });
  const tx = x * settle;
  const tz = 600 * (1 - settle) - 1400 * fly;
  const scale = 1.5 - 0.5 * settle;
  return (
    <div
      style={{
        position: 'absolute',
        left: (W - CARD_W) / 2,
        top: (H - (CARD_W * 9) / 16) / 2,
        transform: `translate3d(${tx}px, 0px, ${tz}px) rotateY(${ry * fly}deg) scale(${scale})`,
        opacity: 1 - fly,
        filter: `brightness(${1.2 - 0.2 * settle})`,
      }}
    >
      <DevicePanel width={CARD_W} enterAt={-30}>
        <Screen still={still} />
      </DevicePanel>
    </div>
  );
};

/** Montage, then wordmark, the tagline and both links. Free and open source; no sales copy. */
export const Cta: React.FC = () => {
  const frame = useCurrentFrame();

  return (
    <AbsoluteFill style={{ perspective: 1600 }}>
      {CARDS.map((c, i) => (
        <Card key={c.still} {...c} i={i} />
      ))}
      <Wordmark at={60} top={230} />
      <Caption text="Try it. Enjoy it. Improve it." accent="Improve" at={84} bottom={330} size={96} />
      <Caption sub weight={600} size={40} text="chessclimb-web.vercel.app" at={110} bottom={244} />
      <Caption sub weight={600} size={40} text="github.com/muhammadkashif247/ChessClimb" at={122} bottom={184} />
      <Caption sub size={34} text="Free & open source" accent="open" at={140} bottom={100} />
      <AbsoluteFill style={{ background: '#ffffff', opacity: interpolate(frame, [0, 6], [0.35, 0], CLAMP), pointerEvents: 'none' }} />
    </AbsoluteFill>
  );
};
