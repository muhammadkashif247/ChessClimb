import React from 'react';
import { Composition } from 'remotion';
import { fixtureManifest } from './fixtures/manifest.fixture';
import { LaunchFilm } from './film/LaunchFilm';
import { useManifest } from './manifest/useManifest';
import { FPS, H, W } from './theme';

/** Real film: waits for captured footage (public/capture/manifest.json). */
const LaunchRoot: React.FC = () => {
  const manifest = useManifest();
  return manifest ? <LaunchFilm manifest={manifest} placeholders={false} /> : null;
};

/** Same timeline with the fixture manifest and grey placeholders, so layout can be checked before capture. */
const PreviewRoot: React.FC = () => <LaunchFilm manifest={fixtureManifest} placeholders />;

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="Launch" component={LaunchRoot} durationInFrames={1200} fps={FPS} width={W} height={H} />
    <Composition id="Preview" component={PreviewRoot} durationInFrames={1200} fps={FPS} width={W} height={H} />
  </>
);
