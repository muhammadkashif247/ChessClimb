// Device profile and speed test (spec 15 §2). Every browser API is optional and falls back safely.
import type { Engine } from './engine';

export type Device = {
  cores: number;
  memoryGb: number | null;
  phone: boolean;
  battery: { charging: boolean; level: number } | null;
  saveData: boolean;
};

export type Profile = { nps: number; measuredAt: number; ua: string };

const BENCH_NODES = 300_000;
const PROFILE_KEY = 'cc:engine:profile';
const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

// The optional navigator fields, typed loosely because not every browser has them.
type NavLike = {
  hardwareConcurrency?: number;
  deviceMemory?: number;
  connection?: { saveData?: boolean };
  getBattery?: () => Promise<{ charging: boolean; level: number }>;
};

function phoneScreen(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(pointer: coarse)').matches && window.innerWidth < 768;
}

async function readBattery(nav: NavLike): Promise<Device['battery']> {
  try {
    const b = await nav.getBattery?.();
    return b ? { charging: b.charging, level: b.level } : null;
  } catch {
    return null;
  }
}

export async function readDevice(): Promise<Device> {
  const nav: NavLike = typeof navigator === 'undefined' ? {} : (navigator as unknown as NavLike);
  const cores = nav.hardwareConcurrency;
  const memory = nav.deviceMemory;
  return {
    cores: typeof cores === 'number' && cores >= 1 ? cores : 2,
    memoryGb: typeof memory === 'number' && memory > 0 ? memory : null,
    phone: phoneScreen(),
    battery: await readBattery(nav),
    saveData: nav.connection?.saveData === true,
  };
}

// Nodes per second for a bench result: the engine's own figure, else nodes over elapsed time, else null.
export async function measureNps(engine: Pick<Engine, 'bench'>): Promise<number | null> {
  const r = await engine.bench(BENCH_NODES);
  if (r.nps !== null) return r.nps;
  return r.ms > 0 ? (r.nodes * 1000) / r.ms : null;
}

// Missing, corrupt or unreadable storage reads as no profile.
export function loadProfile(): Profile | null {
  try {
    const p: unknown = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? 'null');
    if (!p || typeof p !== 'object') return null;
    const { nps, measuredAt, ua } = p as Record<string, unknown>;
    return typeof nps === 'number' && typeof measuredAt === 'number' && typeof ua === 'string'
      ? { nps, measuredAt, ua }
      : null;
  } catch {
    return null;
  }
}

export function saveProfile(profile: Profile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Storage full or blocked: the next visit simply measures again.
  }
}

export function needsMeasure(profile: Profile | null, now: number, ua: string): boolean {
  return profile === null || now - profile.measuredAt > MAX_AGE_MS || profile.ua !== ua;
}
