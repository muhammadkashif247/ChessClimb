// 62 s original bed: A minor, 120 BPM, i-VI-III-VII (Am F C G), one chord per bar.
// Sections follow the v3 edit: drop 3 s, Review lift 23 s, breakdown 39-41 s before the montage, Assistant lift 48 s, impact 55 s.
import { ENV, SR, addVoice, biquad, rng, stereoBuffer } from './dsp.mjs';
import { addImpact, addRiser } from './sfx.mjs';

export const SECONDS = 62;
const FADE = 1.5;          // last 1.5 s fade
const DROP = 3.0;
const BREAK = [39, 41];    // drums drop out just before the Puzzles cut
const OPEN = 23;           // Review: pads open up, shaker enters
const LIFT = 48;           // Assistant: counter-melody and arp change
const IMPACT = 55.0;       // final hit = outro cut (frame 1650)
const GAIN = 2.1;         // pre-bus gain, tuned against measured LUFS

const rand = rng(7);
const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
const CHORDS = [
  { root: 33, pad: [57, 60, 64] }, // Am (A1 sub)
  { root: 29, pad: [53, 57, 60] }, // F
  { root: 36, pad: [60, 64, 67] }, // C
  { root: 31, pad: [55, 59, 62] }, // G
];

const inDrums = (t) => (t >= DROP && t < BREAK[0]) || (t >= BREAK[1] && t < IMPACT);

function addPad(buf, start, dur, midis, amp, pan) {
  const open = start >= OPEN ? 900 : 0;
  for (const m of midis) {
    addVoice(buf, start, dur, pan, () => {
      const f = hz(m);
      const lp = biquad('lp', 1000, 0.8);
      let p0 = 0, p1 = 0;
      return (t, i) => {
        if (i % 128 === 0) lp.set(700 + open + 900 * (0.5 + 0.5 * Math.sin((2 * Math.PI * t) / 9 + start)));
        p0 += (2 * Math.PI * f * 1.0009) / SR;
        p1 += (2 * Math.PI * f * 0.9991) / SR;
        let s = 0;
        for (let k = 1; k <= 6; k++) s += (Math.sin(k * p0) + Math.sin(k * p1)) / (2 * k);
        const env = Math.min(1, t / 0.6) * Math.min(1, Math.max(0, (dur - t) / 0.8));
        return lp.process(s * 0.5) * env * amp * 0.12;
      };
    });
  }
}

function addPluck(buf, start, midi, vel, pan, decay = 0.17) {
  const f = hz(midi);
  addVoice(buf, start, 0.6, pan, () => {
    let ph = 0;
    return (t) => {
      ph += (2 * Math.PI * f) / SR;
      const env = Math.min(1, t / 0.004) * Math.exp(-t / decay) * ENV(t, 0.6, 0.004, 0.05);
      return (Math.sin(ph) + 0.3 * Math.sin(3 * ph) * Math.exp(-t / 0.05)) * env * 0.16 * vel;
    };
  });
}

function addKick(buf, start) {
  addVoice(buf, start, 0.5, 0, () => {
    let ph = 0;
    return (t) => {
      ph += (2 * Math.PI * (46 + 120 * Math.exp(-t / 0.03))) / SR;
      return Math.sin(ph) * Math.exp(-t / 0.2) * ENV(t, 0.5, 0.002, 0.05) * 0.9;
    };
  });
}

function addClap(buf, start) {
  addVoice(buf, start, 0.2, 0.15, () => {
    const bp = biquad('bp', 1500, 1.1);
    return (t) => {
      let e = t >= 0.03 ? Math.exp(-(t - 0.03) / 0.09) * 0.7 : 0;
      for (const b of [0, 0.011, 0.022]) if (t >= b) e += Math.exp(-(t - b) / 0.01) * 0.5;
      return bp.process(rand()) * e * ENV(t, 0.2, 0.001, 0.03) * 0.35;
    };
  });
}

function addHat(buf, start, vel, pan, decay = 0.025) {
  addVoice(buf, start, 0.06, pan, () => {
    const hp = biquad('hp', 7000, 0.9);
    return (t) => hp.process(rand()) * Math.exp(-t / decay) * ENV(t, 0.06, 0.001, 0.02) * 0.09 * vel;
  });
}

function addSub(buf, start, midi) {
  addVoice(buf, start, 2.0, 0, () => {
    let ph = 0;
    const f = hz(midi);
    return (t) => {
      ph += (2 * Math.PI * f) / SR;
      return (Math.sin(ph) + 0.2 * Math.sin(2 * ph)) * ENV(t, 2.0, 0.01, 0.08) * 0.38;
    };
  });
}

/** Layers bar by bar. Pads and plucks on the main bus; arp feeds a ping-pong delay. */
export function renderMusic() {
  const main = stereoBuffer(SECONDS);
  const arp = stereoBuffer(SECONDS);
  const bars = SECONDS / 2;

  for (let k = 0; k < bars; k++) {
    const t = 2 * k;
    const chord = CHORDS[k % 4];
    if (t >= IMPACT) continue; // final chord is scheduled below
    const amp = t < DROP ? 0.7 : t >= BREAK[0] && t < BREAK[1] ? 1.3 : 1.0;
    addPad(main, t, 2.6, chord.pad, amp, k % 2 ? 0.25 : -0.25);
    if (inDrums(t)) addSub(main, t, chord.root);
  }
  // Tonal tail: the final chord rings to the end of the file, under the fade.
  addPad(main, IMPACT, SECONDS - IMPACT, CHORDS[0].pad, 1.1, 0);

  const ARP_A = [0, 1, 2, 1];
  const ARP_B = [2, 0, 1, 0];
  for (let t = DROP; t < IMPACT; t += 0.25) {
    const j = Math.round(t * 4);
    const chord = CHORDS[Math.floor(t / 2) % 4];
    const pattern = t >= LIFT ? ARP_B : ARP_A;
    const note = chord.pad[pattern[j % 4]] + 12;
    addPluck(arp, t, note, j % 2 === 0 ? 1 : 0.7, j % 2 ? 0.35 : -0.35);
  }

  // Assistant lift: counter-melody an octave above the pads, one note per beat.
  for (let t = LIFT; t < IMPACT; t += 0.5) {
    const chord = CHORDS[Math.floor(t / 2) % 4];
    const idx = Math.round(t * 2) % 4;
    addPluck(main, t, chord.pad[[2, 1, 0, 1][idx]] + 24, 0.45, -0.2, 0.3);
  }

  for (let t = 0; t < IMPACT; t += 0.5) {
    if (!inDrums(t)) continue;
    addKick(main, t);
    const bar = Math.floor(t / 2) * 2;
    if (Math.abs(t - bar - 0.5) < 1e-6 || Math.abs(t - bar - 1.5) < 1e-6) addClap(main, t);
  }
  for (let t = 0; t < IMPACT; t += 0.25) {
    if (!inDrums(t)) continue;
    const accent = Math.round(t * 4) % 2 === 1 ? 1.0 : 0.6;
    addHat(main, t, accent * (0.6 + 0.4 * ((rand() + 1) / 2)), 0.3 * rand());
  }
  // Review lift: extra 16th shaker from 15 s, kept out of the breakdown.
  for (let t = OPEN; t < IMPACT; t += 0.125) {
    if (!inDrums(t) && !(t >= OPEN && t < BREAK[0]) && !(t >= BREAK[1] && t < IMPACT)) continue;
    if (t >= BREAK[0] && t < BREAK[1]) continue;
    addHat(main, t, 0.45 + 0.2 * ((rand() + 1) / 2), 0.5 * rand(), 0.012);
  }

  addRiser(main, 0, DROP, 1);
  addImpact(main, IMPACT, 1);

  // Ping-pong dotted-eighth delay on the arp bus, mixed under the pads.
  const D = Math.round(0.375 * SR);
  const dl = new Float32Array(main.L.length);
  const dr = new Float32Array(main.L.length);
  for (let i = 0; i < dl.length; i++) {
    dl[i] = arp.L[i] + 0.38 * (i >= D ? dr[i - D] : 0);
    dr[i] = arp.R[i] + 0.38 * (i >= D ? dl[i - D] : 0);
    main.L[i] += 0.8 * dl[i];
    main.R[i] += 0.8 * dr[i];
  }

  // Master: gain, compression, soft clip, final fade.
  const { L, R } = main;
  for (let i = 0; i < L.length; i++) { L[i] *= GAIN; R[i] *= GAIN; }
  compress(L, R, 0.25, 2.5);
  for (let i = 0; i < L.length; i++) {
    const t = i / SR;
    const f0 = SECONDS - FADE;
    const fade = t < f0 ? 1 : 0.5 + 0.5 * Math.cos((Math.PI * (t - f0)) / FADE);
    L[i] = Math.tanh(L[i]) * fade;
    R[i] = Math.tanh(R[i]) * fade;
  }
  return main;
}

/** Feed-forward peak compressor on the stereo sum (linked gain). */
function compress(L, R, thr, ratio, atk = 0.01, rel = 0.2) {
  const a = Math.exp(-1 / (atk * SR));
  const r = Math.exp(-1 / (rel * SR));
  let env = 0;
  for (let i = 0; i < L.length; i++) {
    const x = Math.max(Math.abs(L[i]), Math.abs(R[i]));
    env = x > env ? a * env + (1 - a) * x : r * env + (1 - r) * x;
    const g = env > thr ? (thr + (env - thr) / ratio) / env : 1;
    L[i] *= g;
    R[i] *= g;
  }
}
