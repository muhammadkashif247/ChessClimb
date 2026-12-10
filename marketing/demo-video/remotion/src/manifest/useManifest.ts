import { useEffect, useState } from 'react';
import { cancelRender, continueRender, delayRender, staticFile } from 'remotion';
import type { Manifest } from './types';

/** Loads the captured-footage manifest; holds the render until it arrives. */
export const useManifest = (): Manifest | null => {
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [handle] = useState(() => delayRender('loading capture manifest'));

  useEffect(() => {
    fetch(staticFile('capture/manifest.json'))
      .then((r) => {
        if (!r.ok) throw new Error(`capture/manifest.json: HTTP ${r.status}`);
        return r.json() as Promise<Manifest>;
      })
      .then((m) => {
        setManifest(m);
        continueRender(handle);
      })
      .catch((e: unknown) => cancelRender(e));
  }, [handle]);

  return manifest;
};
