import React from 'react';
import { AbsoluteFill, Img } from 'remotion';
import { Background } from '../components/Background';
import { Highlight } from '../components/Highlight';
import { captureUrl, must, stillBox } from '../manifest/lookup';
import type { Manifest } from '../manifest/types';
import { COLORS, fontFamily, H, W } from '../theme';

const STILL = 'progress-dark';
/** Crop: the "Your top habits" card (stage x 650-1478, y 551-833) fills a 880x320 window. */
const WIN = { w: 880, h: 320, left: 960, top: 300, angle: -4 };
const S = WIN.w / 852;
const ORIGIN = { x: 638, y: 539 };

const text = (extra: React.CSSProperties): React.CSSProperties => ({ position: 'absolute', left: 80, fontFamily, lineHeight: 1, ...extra });

/** YouTube-style thumbnail for LinkedIn and X: a big score, a joke line, and the real habit card tilted with a ring. */
export const Thumbnail: React.FC<{ manifest: Manifest }> = ({ manifest }) => {
  const row = stillBox(manifest, STILL, 'habitRow0');
  return (
    <AbsoluteFill style={{ background: COLORS.canvas, overflow: 'hidden' }}>
      <Background />
      <div style={text({ top: 200, fontWeight: 800, fontSize: 240, letterSpacing: '-0.04em', color: COLORS.text })}>
        <span style={{ color: COLORS.accent }}>89</span>/100
      </div>
      <div style={text({ top: 470, fontWeight: 800, fontSize: 52, color: 'rgba(255,255,255,0.85)' })}>
        opening mistakes in my games
      </div>
      <div
        style={text({
          top: 580,
          fontWeight: 800,
          fontSize: 44,
          color: COLORS.text,
          background: 'rgba(11,17,32,0.84)',
          borderRadius: 18,
          padding: '14px 34px',
        })}
      >
        So I built an app to roast me.
      </div>
      <div style={text({ top: 800, fontWeight: 800, fontSize: 72, letterSpacing: '-0.04em', color: COLORS.text })}>
        Chess<span style={{ color: COLORS.accent }}>Climb</span>
      </div>
      <div style={text({ top: 905, fontWeight: 500, fontSize: 32, color: 'rgba(255,255,255,0.7)' })}>
        Free &amp; open source · AI coach
      </div>

      <div
        style={{
          position: 'absolute',
          left: WIN.left,
          top: WIN.top,
          width: WIN.w,
          height: WIN.h,
          transform: `rotate(${WIN.angle}deg)`,
          transformOrigin: 'center',
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            overflow: 'hidden',
            borderRadius: 22,
            boxShadow: '0 30px 60px rgba(0,0,0,0.6)',
            border: `1px solid ${COLORS.edge}`,
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: W,
              height: H,
              transform: `scale(${S}) translate(${-ORIGIN.x}px, ${-ORIGIN.y}px)`,
              transformOrigin: '0 0',
            }}
          >
            <Img src={captureUrl(must(manifest.stills[STILL], STILL).file)} style={{ position: 'absolute', left: 0, top: 0, width: W, height: H }} />
            <Highlight box={row} at={-60} pad={6} />
          </div>
        </div>
        <div
          style={{
            position: 'absolute',
            left: S * (row.x + row.w - ORIGIN.x) - 26,
            top: S * (row.y - ORIGIN.y) - 26,
            width: 52,
            height: 52,
            borderRadius: '50%',
            background: '#ef4444',
            border: `4px solid ${COLORS.canvas}`,
            color: '#fff',
            fontFamily,
            fontWeight: 800,
            fontSize: 24,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          ??
        </div>
      </div>
    </AbsoluteFill>
  );
};
