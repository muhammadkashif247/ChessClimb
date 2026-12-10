import React from 'react';
import { Sequence } from 'remotion';
import { SfxAudio } from './SfxAudio';
import type { Cue } from './cues';

/** Places each sound at its frame (relative to the parent sequence). */
export const CueTrack: React.FC<{ cues: Cue[] }> = ({ cues }) => (
  <>
    {cues.map((c, i) => (
      <Sequence key={i} from={c.frame}>
        <SfxAudio cue={c} />
      </Sequence>
    ))}
  </>
);
