import React from 'react';
import { AbsoluteFill, Audio, Composition, Sequence, Still, staticFile } from 'remotion';
import { SfxAudio } from './audio/SfxAudio';
import type { Cue } from './audio/cues';
import { Background } from './components/Background';
import { fixtureManifest } from './fixtures/manifest.fixture';
import { FilmContext } from './film/FilmContext';
import { LaunchFilm } from './film/LaunchFilm';
import { useManifest } from './manifest/useManifest';
import * as HookA from './scenes/HookA';
import * as HookB from './scenes/HookB';
import * as HookC from './scenes/HookC';
import { Thumbnail } from './scenes/Thumbnail';
import { COLORS, FPS, H, W } from './theme';

const LAUNCH_FRAMES = 1860;
const HOOK_FRAMES = 90;

/** Real film: waits for captured footage (public/capture/manifest.json). */
const LaunchRoot: React.FC = () => {
  const manifest = useManifest();
  return manifest ? <LaunchFilm manifest={manifest} placeholders={false} /> : null;
};

/** Same timeline with the fixture manifest and grey placeholders, so layout can be checked before capture. */
const PreviewRoot: React.FC = () => <LaunchFilm manifest={fixtureManifest} placeholders />;

/** Real footage for the scenes whose keys exist; used to check every highlight at full resolution. */
const VerifyRoot: React.FC = () => {
  const manifest = useManifest();
  return manifest ? <LaunchFilm manifest={manifest} placeholders={false} only={[0, 165, 435, 570, 690, 930, 1110, 1440]} /> : null;
};

/** One hook on its own (90 frames) over the music intro with its own SFX accents, for choosing between A, B and C. */
const hookRoot = (Scene: React.FC, cues: () => Cue[]): React.FC => () => {
  const manifest = useManifest();
  if (!manifest) return null;
  return (
    <FilmContext.Provider value={{ manifest, placeholders: false }}>
      <AbsoluteFill style={{ background: COLORS.canvas, overflow: 'hidden' }}>
        <Background />
        <Scene />
        {cues().map((c, i) => (
          <Sequence key={i} from={c.frame}>
            <SfxAudio cue={c} />
          </Sequence>
        ))}
        <Audio src={staticFile('audio/music.wav')} volume={0.7} />
      </AbsoluteFill>
    </FilmContext.Provider>
  );
};

/** Thumbnail still: waits for the manifest, then renders the real habit card. */
const ThumbnailRoot: React.FC = () => {
  const manifest = useManifest();
  return manifest ? <Thumbnail manifest={manifest} /> : null;
};

export const RemotionRoot: React.FC = () => (
  <>
    <Still id="Thumbnail" component={ThumbnailRoot} width={W} height={H} />
    <Composition id="Launch" component={LaunchRoot} durationInFrames={LAUNCH_FRAMES} fps={FPS} width={W} height={H} />
    <Composition id="Verify" component={VerifyRoot} durationInFrames={LAUNCH_FRAMES} fps={FPS} width={W} height={H} />
    <Composition id="Preview" component={PreviewRoot} durationInFrames={LAUNCH_FRAMES} fps={FPS} width={W} height={H} />
    <Composition id="HookA" component={hookRoot(HookA.Hook, HookA.hookCues)} durationInFrames={HOOK_FRAMES} fps={FPS} width={W} height={H} />
    <Composition id="HookB" component={hookRoot(HookB.Hook, HookB.hookCues)} durationInFrames={HOOK_FRAMES} fps={FPS} width={W} height={H} />
    <Composition id="HookC" component={hookRoot(HookC.Hook, HookC.hookCues)} durationInFrames={HOOK_FRAMES} fps={FPS} width={W} height={H} />
  </>
);
