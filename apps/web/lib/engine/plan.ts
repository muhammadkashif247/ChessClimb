// Turns a device profile into engine workers, search length and background rules (spec 15 §2). Pure.
import type { Device } from './device';

export type Plan = {
  maxWorkers: number;
  workers: number;
  nodes: number;
  background: boolean;
  reasons: string[];
};

const DEFAULT_NODES = 80_000;
const MIN_NODES = 60_000;
const MAX_NODES = 150_000;
const TARGET_SECONDS = 0.15;

// Each rule only lowers the limit, and adds its reason when it is the one that lowers it.
class Limit {
  value: number;
  readonly reasons: string[] = [];

  constructor(start: number) {
    this.value = start;
  }

  cap(max: number, reason: string): void {
    if (max < this.value) {
      this.value = max;
      this.reasons.push(reason);
    }
  }
}

export function plan(device: Device, nps: number | null, opts: { lowPower: boolean }): Plan {
  const limit = new Limit(Math.max(1, device.cores - 1));
  limit.cap(device.phone ? 2 : 4, device.phone ? 'Phone: up to 2 engines' : 'Desktop: up to 4 engines');

  const gb = device.memoryGb;
  if (gb !== null && gb <= 2) limit.cap(1, 'Low memory (2 GB or less): 1 engine');
  else if (gb !== null && gb <= 4) limit.cap(2, 'Memory 4 GB or less: up to 2 engines');

  if (device.saveData) limit.cap(1, 'Data saver on: 1 engine');

  const battery = device.battery;
  if (battery && !battery.charging) {
    if (battery.level < 0.3) limit.cap(1, 'Low battery: 1 engine');
    else limit.cap(2, 'On battery: using fewer cores');
  }

  if (opts.lowPower) limit.cap(1, 'Power saving on: 1 engine');

  const workers = limit.value;
  const reasons = [`Using ${workers} of ${device.cores} CPU cores`, ...limit.reasons];
  reasons.push(nps === null ? 'Speed not measured yet: default search length' : "Search length set for this device's speed");

  return {
    maxWorkers: workers,
    workers,
    nodes: nps === null ? DEFAULT_NODES : Math.min(MAX_NODES, Math.max(MIN_NODES, Math.round(nps * TARGET_SECONDS))),
    // Hidden-tab analysis runs only on a desktop that is charging, or whose battery is unknown.
    background: !device.phone && (battery === null || battery.charging),
    reasons,
  };
}
