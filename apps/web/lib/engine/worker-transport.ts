// Real transport: the stockfish.js lite single-threaded worker, which speaks UCI over postMessage.
// The file is copied into public/engine/ by scripts/copy-engine.mjs. Keep the two names in step.
import type { EngineTransport } from './engine';

export const ENGINE_WORKER_URL = '/engine/stockfish-19-lite-single.js';

export function createWorkerTransport(url: string = ENGINE_WORKER_URL): EngineTransport {
  const worker = new Worker(url);
  return {
    send: (line) => worker.postMessage(line),
    onLine: (handler) => {
      worker.onmessage = (e: MessageEvent) => handler(String(e.data));
    },
    // A failed script load reports little more than "Script error.", so the URL goes in the message.
    onError: (handler) => {
      worker.onerror = (e: ErrorEvent) => handler(`${e.message || 'worker failed to start'} (${url})`);
    },
    terminate: () => worker.terminate(),
  };
}
