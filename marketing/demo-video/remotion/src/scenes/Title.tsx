import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { Caption } from '../components/Caption';
import { Screen } from '../components/Screen';
import { Stage } from '../components/Stage';
import { VirtualCamera } from '../components/VirtualCamera';
import { Wordmark } from '../components/Wordmark';
import { useFilm } from '../film/FilmContext';
import { stillBox } from '../manifest/lookup';
import { CLAMP } from '../theme';

const STILL = 'review-step-dark';

/** Board pulls back and fades behind the assembling wordmark. */
export const Title: React.FC = () => {
  const { manifest } = useFilm();
  const frame = useCurrentFrame();
  const board = stillBox(manifest, STILL, 'board');
  const fade = interpolate(frame, [0, 50], [0.9, 0.22], CLAMP);

  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ opacity: fade, filter: 'blur(6px)' }}>
        <Stage>
          <VirtualCamera keys={[{ frame: 0, box: board, zoom: 1.2 }, { frame: 90, zoom: 1 }]}>
            <Screen still={STILL} />
          </VirtualCamera>
        </Stage>
      </AbsoluteFill>
      <Wordmark at={14} />
      <Caption sub text="Free & open source. Powered by Stockfish." accent="Stockfish" at={50} bottom={300} />
    </AbsoluteFill>
  );
};
