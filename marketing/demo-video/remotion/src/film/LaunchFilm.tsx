import React from 'react';
import { AbsoluteFill, Audio, Sequence, staticFile } from 'remotion';
import { Background } from '../components/Background';
import { Transition } from '../components/Transition';
import { SfxAudio } from '../audio/SfxAudio';
import type { Cue } from '../audio/cues';
import type { Manifest } from '../manifest/types';
import { COLORS } from '../theme';
import { FilmContext } from './FilmContext';
import * as Hook from '../scenes/Hook';
import * as Title from '../scenes/Title';
import * as Today from '../scenes/Today';
import * as Review from '../scenes/Review';
import * as Puzzles from '../scenes/Puzzles';
import * as Assistant from '../scenes/Assistant';
import * as Progress from '../scenes/Progress';
import * as Cta from '../scenes/Cta';

type CueFn = (m: Manifest) => Cue[];

// Beat table from STORYBOARD.md (absolute frames at 30 fps).
const SCENES: { from: number; dur: number; Scene: React.FC; cues: CueFn }[] = [
  { from: 0, dur: 90, Scene: Hook.Hook, cues: Hook.hookCues },
  { from: 90, dur: 90, Scene: Title.Title, cues: () => [] },
  { from: 180, dur: 180, Scene: Today.Today, cues: Today.todayCues },
  { from: 360, dur: 210, Scene: Review.Review, cues: Review.reviewCues },
  { from: 570, dur: 150, Scene: Puzzles.Puzzles, cues: Puzzles.puzzlesCues },
  { from: 720, dur: 180, Scene: Assistant.Assistant, cues: Assistant.assistantCues },
  { from: 900, dur: 120, Scene: Progress.Progress, cues: Progress.progressCues },
  { from: 1020, dur: 180, Scene: Cta.Cta, cues: Cta.ctaCues },
];

// Cut points. The overlay hides each hard cut under its peak; a whoosh leads into it.
const TRANSITIONS: { at: number; kind: 'zoom' | 'blur' | 'wipe' }[] = [
  { at: 90, kind: 'zoom' },
  { at: 180, kind: 'wipe' },
  { at: 360, kind: 'blur' },
  { at: 570, kind: 'zoom' },
  { at: 720, kind: 'wipe' },
  { at: 900, kind: 'blur' },
];

export const LaunchFilm: React.FC<{ manifest: Manifest; placeholders: boolean }> = ({ manifest, placeholders }) => (
  <FilmContext.Provider value={{ manifest, placeholders }}>
    <AbsoluteFill style={{ background: COLORS.canvas, overflow: 'hidden' }}>
      <Background />
      {SCENES.map(({ from, dur, Scene, cues }) => (
        <Sequence key={from} from={from} durationInFrames={dur}>
          <Scene />
          {cues(manifest).map((c, i) => (
            <Sequence key={i} from={c.frame}>
              <SfxAudio cue={c} />
            </Sequence>
          ))}
        </Sequence>
      ))}
      {TRANSITIONS.map((t) => (
        <Transition key={t.at} at={t.at} kind={t.kind} />
      ))}
      {/* Whoosh leads each cut by 12 frames so its peak lands on the cut. The CTA cut has no visual transition: it opens on a white flash. */}
      {[...TRANSITIONS.map((t) => t.at), 1020].map((at) => (
        <Sequence key={`whoosh-${at}`} from={at - 12}>
          <SfxAudio cue={{ frame: 0, sfx: 'whoosh', volume: 0.45 }} />
        </Sequence>
      ))}
      <Audio src={staticFile('audio/music.wav')} volume={0.7} />
    </AbsoluteFill>
  </FilmContext.Provider>
);
