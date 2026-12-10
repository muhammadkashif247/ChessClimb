import React from 'react';
import { AbsoluteFill, Img } from 'remotion';
import { ClipPlayer } from '../clips/ClipPlayer';
import { ClipSeg, clipSegments } from '../clips/timeline';
import { useFilm } from '../film/FilmContext';
import { captureUrl, must } from '../manifest/lookup';
import { H, W, fontFamily } from '../theme';

const FILL: React.CSSProperties = { position: 'absolute', left: 0, top: 0, width: W, height: H };

/** A captured still (by manifest name) or a live clip (trimmed, optionally speed-ramped via `segs`). Grey placeholder in Preview. */
export const Screen: React.FC<{ still?: string; clip?: string; segs?: ClipSeg[] }> = ({ still, clip, segs }) => {
  const { manifest, placeholders } = useFilm();
  if (placeholders) return <Placeholder label={clip ?? still ?? ''} />;
  if (clip) {
    const entry = must(manifest.clips[clip], `clip ${clip}`);
    return <ClipPlayer clip={clip} segs={clipSegments(entry, segs)} />;
  }
  return <Img src={captureUrl(must(manifest.stills[still ?? ''], `still ${still}`).file)} style={FILL} />;
};

const Placeholder: React.FC<{ label: string }> = ({ label }) => (
  <AbsoluteFill
    style={{
      ...FILL,
      background: '#374151',
      color: '#d1d5db',
      fontFamily,
      fontSize: 64,
      fontWeight: 800,
      alignItems: 'center',
      justifyContent: 'center',
    }}
  >
    {label}
  </AbsoluteFill>
);
