import React from 'react';
import { AbsoluteFill } from 'remotion';
import { Caption } from '../components/Caption';
import { Cursor } from '../components/Cursor';
import type { CursorPoint } from '../components/cursor-path';
import { DevicePanel } from '../components/DevicePanel';
import { Highlight } from '../components/Highlight';
import { Screen } from '../components/Screen';
import { Stage } from '../components/Stage';
import { CameraKey, VirtualCamera } from '../components/VirtualCamera';
import type { Cue } from '../audio/cues';
import { useFilm } from '../film/FilmContext';
import { center, stillBox } from '../manifest/lookup';
import { W } from '../theme';

const STILL = 'today-dark';
const PANEL_W = 1280;

export const todayCues = (): Cue[] => [
  { frame: 40, sfx: 'pop', volume: 0.6 },
  { frame: 66, sfx: 'click', volume: 0.6 },
  { frame: 72, sfx: 'pop', volume: 0.6 },
];

/** Today page in a tilting panel: camera settles on the plan, then on Start; cursor clicks Start. */
export const Today: React.FC = () => {
  const { manifest } = useFilm();
  const plan = stillBox(manifest, STILL, 'plan');
  const start = stillBox(manifest, STILL, 'startButton');
  const s = center(start);
  const path: CursorPoint[] = [
    { frame: 0, x: 1500, y: 180 },
    { frame: 44, x: s.x, y: s.y },
    { frame: 66, x: s.x, y: s.y, click: true },
  ];
  const keys: CameraKey[] = [
    { frame: 0, zoom: 1 },
    { frame: 14, box: plan, zoom: 1.5 },
    { frame: 48, box: start, zoom: 1.6 },
    { frame: 120, box: start, zoom: 1.6 },
  ];

  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', left: (W - PANEL_W) / 2, top: 80 }}>
        <DevicePanel width={PANEL_W} tiltX={5} tiltY={-6}>
          <VirtualCamera keys={keys}>
            <Screen still={STILL} />
            <Highlight box={plan} at={40} until={100} />
            <Highlight box={start} at={72} until={114} />
            <Cursor path={path} />
          </VirtualCamera>
        </DevicePanel>
      </div>
      <Caption text="A daily plan to fix them." at={6} until={114} bottom={90} />
    </AbsoluteFill>
  );
};
