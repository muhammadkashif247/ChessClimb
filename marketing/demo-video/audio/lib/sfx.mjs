// One-shot sound effects and the riser/impact shared with the music bed.
import { ENV, SR, addVoice, biquad, normalizePeak, rng, stereoBuffer } from './dsp.mjs';

/** Rising noise sweep plus sine sweep over `dur` seconds, ending hard at the drop. */
export function addRiser(buf, start, dur, gain = 1) {
  const noise = rng(21);
  addVoice(buf, start, dur, 0, () => {
    const bp = biquad('bp', 300, 1.5);
    return (t, i) => {
      if (i % 64 === 0) bp.set(300 * Math.pow(30, t / dur));
      return bp.process(noise()) * Math.pow(t / dur, 1.6) * 0.22 * gain * ENV(t, dur, 0.05, 0.02);
    };
  });
  addVoice(buf, start, dur, 0, () => {
    let ph = 0;
    return (t) => {
      ph += (2 * Math.PI * 150 * Math.pow(4, t / dur)) / SR;
      return Math.sin(ph) * Math.pow(t / dur, 2) * 0.07 * gain * ENV(t, dur, 0.05, 0.02);
    };
  });
}

/** Sub boom plus filtered crash; the long decay is cut with a release so it never clicks. */
export function addImpact(buf, start, gain = 1) {
  const dur = 3;
  const noise = rng(77);
  addVoice(buf, start, dur, 0, () => {
    let ph = 0;
    return (t) => {
      ph += (2 * Math.PI * (28 + 40 * Math.exp(-t / 0.25))) / SR;
      return Math.sin(ph) * Math.exp(-t / 0.9) * 0.9 * gain * ENV(t, dur, 0.003, 0.2);
    };
  });
  addVoice(buf, start, dur, 0, () => {
    const hp = biquad('hp', 2500, 0.7);
    return (t) => hp.process(noise()) * Math.exp(-t / 1.1) * 0.22 * gain * ENV(t, dur, 0.002, 0.2);
  });
}

/** Short tones and noise, each normalized to -3 dBFS so Remotion's volume sets the mix. */
export function makeSfx() {
  const out = {};
  const peak = 0.708;

  const w = stereoBuffer(0.9);
  const nl = rng(101);
  const nr = rng(102);
  addVoice(w, 0, 0.9, -0.3, () => {
    const bp = biquad('bp', 500, 0.9);
    return (t, i) => {
      if (i % 64 === 0) bp.set(500 * Math.pow(10, t / 0.9));
      return bp.process(nl()) * Math.sin((Math.PI * t) / 0.9) ** 2 * ENV(t, 0.9, 0.01, 0.05);
    };
  });
  addVoice(w, 0, 0.9, 0.3, () => {
    const bp = biquad('bp', 500, 0.9);
    return (t, i) => {
      if (i % 64 === 0) bp.set(500 * Math.pow(10, t / 0.9));
      return bp.process(nr()) * Math.sin((Math.PI * t) / 0.9) ** 2 * ENV(t, 0.9, 0.01, 0.05);
    };
  });
  normalizePeak(w, peak);
  out.whoosh = w;

  const c = stereoBuffer(0.04);
  addVoice(c, 0, 0.04, 0, () => (t) => Math.sin(2 * Math.PI * 2200 * t) * Math.exp(-t / 0.0045) * ENV(t, 0.04, 0.0005, 0.01));
  normalizePeak(c, peak);
  out.click = c;

  const p = stereoBuffer(0.22);
  addVoice(p, 0, 0.22, 0, () => {
    let ph = 0;
    return (t) => {
      ph += (2 * Math.PI * (600 + 700 * (1 - Math.exp(-t / 0.03)))) / SR;
      return Math.sin(ph) * Math.exp(-t / 0.05) * ENV(t, 0.22, 0.002, 0.02);
    };
  });
  normalizePeak(p, peak);
  out.pop = p;

  const rs = stereoBuffer(3);
  addRiser(rs, 0, 3, 1);
  normalizePeak(rs, peak);
  out.riser = rs;

  const im = stereoBuffer(3);
  addImpact(im, 0, 1);
  normalizePeak(im, peak);
  out.impact = im;
  return out;
}
