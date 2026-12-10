// Small DSP toolkit for the launch-film audio. Plain Node, no dependencies.
import { writeFileSync } from 'node:fs';

export const SR = 48000;

/** Seeded PRNG (mulberry32) returning values in [-1, 1). Deterministic output across runs. */
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
}

/** RBJ biquad (lp | hp | bp). `set(f)` retunes; call it every ~128 samples for sweeps. */
export function biquad(type, fc, q = 0.707) {
  const c = { b0: 0, b1: 0, b2: 0, a1: 0, a2: 0 };
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const set = (f) => {
    const w = (2 * Math.PI * Math.min(Math.max(f, 20), SR * 0.45)) / SR;
    const cw = Math.cos(w);
    const al = Math.sin(w) / (2 * q);
    let b0, b1, b2;
    if (type === 'lp') { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = b0; }
    else if (type === 'hp') { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = b0; }
    else { b0 = al; b1 = 0; b2 = -al; }
    const a0 = 1 + al;
    Object.assign(c, { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: (-2 * cw) / a0, a2: (1 - al) / a0 });
  };
  set(fc);
  return {
    set,
    process(x) {
      const y = c.b0 * x + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      return y;
    },
  };
}

/** Attack/release envelope: fades in over `a` s and out over the last `r` s of a `dur` s voice. */
export const ENV = (t, dur, a = 0.002, r = 0.01) =>
  Math.min(1, t / a) * Math.min(1, Math.max(0, (dur - t) / r));

export const stereoBuffer = (seconds) => ({
  L: new Float32Array(Math.round(seconds * SR)),
  R: new Float32Array(Math.round(seconds * SR)),
});

/** Adds one voice to a buffer. `factory()` returns a per-sample fn(t, i) so each voice owns its state. */
export function addVoice(buf, start, dur, pan, factory) {
  const i0 = Math.max(0, Math.round(start * SR));
  const i1 = Math.min(buf.L.length, Math.round((start + dur) * SR));
  const gl = Math.cos(((pan + 1) * Math.PI) / 4);
  const gr = Math.sin(((pan + 1) * Math.PI) / 4);
  const fn = factory();
  for (let i = i0; i < i1; i++) {
    const v = fn(i / SR - start, i);
    buf.L[i] += v * gl;
    buf.R[i] += v * gr;
  }
}

export function peakOf(buf) {
  let p = 0;
  for (let i = 0; i < buf.L.length; i++) p = Math.max(p, Math.abs(buf.L[i]), Math.abs(buf.R[i]));
  return p;
}

/** Scales a buffer so its peak sits at `peakLin` (linear). */
export function normalizePeak(buf, peakLin) {
  const k = peakLin / (peakOf(buf) || 1);
  for (let i = 0; i < buf.L.length; i++) { buf.L[i] *= k; buf.R[i] *= k; }
}

/** 16-bit PCM stereo WAV with TPDF dither. */
export function writeWav(path, buf) {
  const n = buf.L.length;
  const dataBytes = n * 4;
  const out = Buffer.alloc(44 + dataBytes);
  out.write('RIFF', 0);
  out.writeUInt32LE(36 + dataBytes, 4);
  out.write('WAVE', 8);
  out.write('fmt ', 12);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(2, 22);
  out.writeUInt32LE(SR, 24);
  out.writeUInt32LE(SR * 4, 28);
  out.writeUInt16LE(4, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36);
  out.writeUInt32LE(dataBytes, 40);
  const r = rng(4242);
  let o = 44;
  const q = (x) => {
    const d = (r() + r()) / 2; // TPDF dither, about one LSB
    const v = Math.round(Math.max(-1, Math.min(1, x)) * 32767 + d);
    return Math.max(-32768, Math.min(32767, v));
  };
  for (let i = 0; i < n; i++) {
    out.writeInt16LE(q(buf.L[i]), o);
    out.writeInt16LE(q(buf.R[i]), o + 2);
    o += 4;
  }
  writeFileSync(path, out);
}
