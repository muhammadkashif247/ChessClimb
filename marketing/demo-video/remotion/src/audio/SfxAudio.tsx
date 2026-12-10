import React from 'react';
import { Audio, staticFile } from 'remotion';
import type { Cue } from './cues';

export const SfxAudio: React.FC<{ cue: Cue }> = ({ cue }) => (
  <Audio src={staticFile(`audio/${cue.sfx}.wav`)} volume={cue.volume ?? 0.5} />
);
