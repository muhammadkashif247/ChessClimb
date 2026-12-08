// Copies the Stockfish lite single-threaded engine (npm `stockfish`) into public/engine/ so the browser
// worker can load it from /engine/. The output is git-ignored. Run by predev and prebuild; idempotent.
import { copyFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'node_modules', 'stockfish', 'bin');
const dest = join(root, 'public', 'engine');
// Must match ENGINE_WORKER_URL in lib/engine/worker-transport.ts.
const FILES = ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm'];

await mkdir(dest, { recursive: true });
for (const file of FILES) {
  await copyFile(join(src, file), join(dest, file));
}
console.log(`copied ${FILES.length} engine files to public/engine/`);
