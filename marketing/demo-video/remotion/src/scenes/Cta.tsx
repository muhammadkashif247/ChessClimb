import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { Caption } from '../components/Caption';
import { DevicePanel } from '../components/DevicePanel';
import { Screen } from '../components/Screen';
import { Wordmark } from '../components/Wordmark';
import type { Cue } from '../audio/cues';
import { CLAMP, COLORS, EASE_IN_OUT, EASE_OUT, H, W, fontFamily } from '../theme';

const CARD_W = 1000;
// Three captures start huge and bright, settle into a montage, then fly back into depth.
const CARDS = [
  { still: 'today-dark', x: -480, ry: 18 },
  { still: 'games-dark', x: 0, ry: 0 },
  { still: 'progress-dark', x: 480, ry: -18 },
];

export const ctaCues = (): Cue[] => [
  { frame: 0, sfx: 'impact', volume: 0.2 },
  { frame: 120, sfx: 'pop', volume: 0.6 },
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

/** Montage from frame 0, then wordmark, tagline, URL and a start pill. A white flash lands on the impact. */
export const Cta: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pill = spring({ frame: Math.max(0, frame - 120), fps, config: { damping: 14 } });

  return (
    <AbsoluteFill style={{ perspective: 1600 }}>
      {CARDS.map((c, i) => (
        <Card key={c.still} {...c} i={i} />
      ))}
      <Wordmark at={60} top={300} />
      <Caption text="Climb your rating." at={76} bottom={300} size={100} />
      <Caption sub text="chessclimb-web.vercel.app · Free" at={92} bottom={230} />
      <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 110 }}>
        <div
          style={{
            fontFamily,
            fontWeight: 800,
            fontSize: 40,
            color: COLORS.canvas,
            background: COLORS.accent,
            padding: '22px 56px',
            borderRadius: 999,
            transform: `scale(${pill})`,
            opacity: interpolate(frame, [120, 124], [0, 1], CLAMP),
          }}
        >
          Start free
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ background: '#ffffff', opacity: interpolate(frame, [0, 6], [0.35, 0], CLAMP), pointerEvents: 'none' }} />
    </AbsoluteFill>
  );
};
