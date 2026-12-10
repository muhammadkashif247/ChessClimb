import React from 'react';
import { AbsoluteFill, Audio, Sequence, staticFile } from 'remotion';
import { Background } from '../components/Background';
import { Transition } from '../components/Transition';
import { SfxAudio } from '../audio/SfxAudio';
import type { Cue } from '../audio/cues';
import type { Manifest } from '../manifest/types';
import { COLORS } from '../theme';
import { FilmContext } from './FilmContext';
import * as HookA from '../scenes/HookA';
import * as HookB from '../scenes/HookB';
import * as HookC from '../scenes/HookC';
import * as Title from '../scenes/Title';
import * as Analysis from '../scenes/Analysis';
import * as Games from '../scenes/Games';
import * as Habits from '../scenes/Habits';
import * as Today from '../scenes/Today';
import * as Review from '../scenes/Review';
import * as Puzzles from '../scenes/Puzzles';
import * as Lessons from '../scenes/Lessons';
import * as AndMore from '../scenes/AndMore';
import * as Assistant from '../scenes/Assistant';
import * as Cta from '../scenes/Cta';

/** Opening hook in Launch: A = the blunder, B = 100 games, C = your habit (default, chosen from the three renders). */
export const HOOK: 'A' | 'B' | 'C' = 'C';
const HOOKS = { A: HookA, B: HookB, C: HookC };

type CueFn = (m: Manifest) => Cue[];

// Beat table (STORYBOARD.md, Beats v3): absolute frames at 30 fps; cuts on multiples of 15.
const SCENES: { from: number; dur: number; Scene: React.FC; cues: CueFn }[] = [
  { from: 0, dur: 90, Scene: HOOKS[HOOK].Hook, cues: HOOKS[HOOK].hookCues },
  { from: 90, dur: 75, Scene: Title.Title, cues: () => [] },
  { from: 165, dur: 165, Scene: Analysis.Analysis, cues: Analysis.analysisCues },
  { from: 330, dur: 105, Scene: Games.Games, cues: Games.gamesCues },
  { from: 435, dur: 135, Scene: Habits.Habits, cues: Habits.habitsCues },
  { from: 570, dur: 120, Scene: Today.Today, cues: Today.todayCues },
  { from: 690, dur: 240, Scene: Review.Review, cues: Review.reviewCues },
  { from: 930, dur: 180, Scene: Puzzles.Puzzles, cues: Puzzles.puzzlesCues },
  { from: 1110, dur: 120, Scene: Lessons.Lessons, cues: Lessons.lessonsCues },
  { from: 1230, dur: 210, Scene: AndMore.AndMore, cues: AndMore.andMoreCues },
  { from: 1440, dur: 210, Scene: Assistant.Assistant, cues: Assistant.assistantCues },
  { from: 1650, dur: 210, Scene: Cta.Cta, cues: Cta.ctaCues },
];

// Cut points. The overlay hides each hard cut under its peak; a whoosh leads into it.
const TRANSITIONS: { at: number; kind: 'zoom' | 'blur' | 'wipe' }[] = [
  { at: 90, kind: 'zoom' },
  { at: 165, kind: 'wipe' },
  { at: 330, kind: 'blur' },
  { at: 435, kind: 'zoom' },
  { at: 570, kind: 'wipe' },
  { at: 690, kind: 'blur' },
  { at: 930, kind: 'zoom' },
  { at: 1110, kind: 'blur' },
  { at: 1230, kind: 'zoom' },
  { at: 1282, kind: 'wipe' },
  { at: 1334, kind: 'blur' },
  { at: 1386, kind: 'zoom' },
  { at: 1440, kind: 'wipe' },
];
const CTA_CUT = 1650;

/** `only` renders just those scenes (by start frame), for checking highlights before every clip exists. */
export const LaunchFilm: React.FC<{ manifest: Manifest; placeholders: boolean; only?: number[] }> = ({ manifest, placeholders, only }) => (
  <FilmContext.Provider value={{ manifest, placeholders }}>
    <AbsoluteFill style={{ background: COLORS.canvas, overflow: 'hidden' }}>
      <Background />
      {SCENES.filter((sc) => !only || only.includes(sc.from)).map(({ from, dur, Scene, cues }) => (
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
      {/* Whoosh leads each cut by 12 frames so its peak lands on the cut. The outro cut has no visual transition: it opens on a white flash. */}
      {[...TRANSITIONS.map((t) => t.at), CTA_CUT].map((at) => (
        <Sequence key={`whoosh-${at}`} from={at - 12}>
          <SfxAudio cue={{ frame: 0, sfx: 'whoosh', volume: 0.45 }} />
        </Sequence>
      ))}
      <Audio src={staticFile('audio/music.wav')} volume={0.7} />
    </AbsoluteFill>
  </FilmContext.Provider>
);
