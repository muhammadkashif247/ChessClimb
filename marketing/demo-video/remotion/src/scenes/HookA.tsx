import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { Caption } from '../components/Caption';
import { Highlight } from '../components/Highlight';
import { LinkMask } from '../components/LinkMask';
import { Scrim } from '../components/Scrim';
import { Screen } from '../components/Screen';
import { Stage } from '../components/Stage';
import { CameraKey, VirtualCamera } from '../components/VirtualCamera';
import type { Cue } from '../audio/cues';
import { useFilm } from '../film/FilmContext';
import { center, stillBox } from '../manifest/lookup';
import { CLAMP, COLORS, fontFamily } from '../theme';

const STILL = 'review-step-dark';

export const hookCues = (): Cue[] => [
  { frame: 0, sfx: 'riser', volume: 0.3 },
  { frame: 34, sfx: 'pop', volume: 0.6 },
  { frame: 44, sfx: 'pop', volume: 0.6 },
];

/** Slam zoom into the review board; a ?? badge pops on the blunder and the eval bar swings. */
export const Hook: React.FC = () => {
  const { manifest } = useFilm();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const board = stillBox(manifest, STILL, 'board');
  const glyph = stillBox(manifest, STILL, 'glyphBlunder');
  const evalBar = stillBox(manifest, STILL, 'evalBar');
  const g = center(glyph);
  const keys: CameraKey[] = [
    { frame: 0, box: board, zoom: 2.1 },
    { frame: 26, box: board, zoom: 1.2 },
    { frame: 90, box: board, zoom: 1.15 },
  ];
  const badge = spring({ frame: Math.max(0, frame - 34), fps, config: { damping: 9, stiffness: 220 } });

  return (
    <AbsoluteFill>
      <Stage>
        <VirtualCamera keys={keys}>
          <Screen still={STILL} />
          <LinkMask left={1300} top={66} width={176} height={36} color="#f8fafc" />
          <Highlight box={glyph} at={34} />
          <Highlight box={evalBar} at={44} />
          <div
            style={{
              position: 'absolute',
              left: g.x - 48,
              top: glyph.y - 84,
              width: 96,
              height: 56,
              borderRadius: 28,
              background: '#f87171',
              color: COLORS.canvas,
              fontFamily,
              fontSize: 40,
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transform: `scale(${badge})`,
              opacity: interpolate(frame, [34, 38], [0, 1], CLAMP),
            }}
          >
            ??
          </div>
        </VirtualCamera>
      </Stage>
      <Scrim />
      <AbsoluteFill style={{ background: COLORS.canvas, opacity: interpolate(frame, [0, 8], [1, 0], CLAMP) }} />
      <Caption text="One move lost it." at={8} until={52} />
      <Caption text="Find it." accent="Find" at={54} />
    </AbsoluteFill>
  );
};
