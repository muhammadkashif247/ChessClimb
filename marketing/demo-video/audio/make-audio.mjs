// Generates the launch-film audio: music bed + SFX. Plain Node, no dependencies.
// Usage: node marketing/demo-video/audio/make-audio.mjs
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { normalizePeak, peakOf, writeWav } from './lib/dsp.mjs';
import { renderMusic } from './lib/music.mjs';
import { makeSfx } from './lib/sfx.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '..', 'remotion', 'public', 'audio');
mkdirSync(outDir, { recursive: true });

const music = renderMusic();
const CEILING = 10 ** (-1 / 20); // -1 dBFS true-ish peak ceiling
const peak = peakOf(music);
if (peak > CEILING) normalizePeak(music, CEILING);
writeWav(join(outDir, 'music.wav'), music);

for (const [name, buf] of Object.entries(makeSfx())) {
  writeWav(join(outDir, `${name}.wav`), buf);
}
console.log(`wrote ${outDir}: music.wav (peak ${peakOf(music).toFixed(3)}), whoosh, click, pop, riser, impact`);
