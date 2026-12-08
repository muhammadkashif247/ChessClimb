import { describe, expect, it } from 'vitest';
import type { Device } from './device';
import { plan } from './plan';

// A desktop on mains power with plenty of memory: the baseline every test changes one thing from.
const DESKTOP: Device = { cores: 8, memoryGb: 16, phone: false, battery: { charging: true, level: 1 }, saveData: false };
const OPTS = { lowPower: false };

describe('plan: workers', () => {
  it('uses cores minus one on a desktop', () => {
    expect(plan({ ...DESKTOP, cores: 8 }, 1_000_000, OPTS).workers).toBe(4);
    expect(plan({ ...DESKTOP, cores: 16 }, 1_000_000, OPTS).workers).toBe(4);
  });

  it('is at least one worker', () => {
    expect(plan({ ...DESKTOP, cores: 1 }, 1_000_000, OPTS).workers).toBe(1);
    expect(plan({ ...DESKTOP, cores: 2 }, 1_000_000, OPTS).workers).toBe(1);
  });

  it('caps a phone at two engines', () => {
    expect(plan({ ...DESKTOP, phone: true, cores: 8 }, 1_000_000, OPTS).maxWorkers).toBe(2);
    expect(plan({ ...DESKTOP, phone: true, cores: 2 }, 1_000_000, OPTS).maxWorkers).toBe(1);
  });

  it('sets workers to maxWorkers at start', () => {
    const p = plan(DESKTOP, 1_000_000, OPTS);
    expect(p.workers).toBe(p.maxWorkers);
  });

  it('caps memory of 2 GB or less at one engine, and 4 GB or less at two', () => {
    expect(plan({ ...DESKTOP, memoryGb: 2 }, 1_000_000, OPTS).maxWorkers).toBe(1);
    expect(plan({ ...DESKTOP, memoryGb: 4 }, 1_000_000, OPTS).maxWorkers).toBe(2);
    expect(plan({ ...DESKTOP, memoryGb: 8 }, 1_000_000, OPTS).maxWorkers).toBe(4);
  });

  it('leaves memory unlimited when it is unknown', () => {
    expect(plan({ ...DESKTOP, memoryGb: null }, 1_000_000, OPTS).maxWorkers).toBe(4);
  });

  it('uses one engine with data saver on', () => {
    expect(plan({ ...DESKTOP, saveData: true }, 1_000_000, OPTS).maxWorkers).toBe(1);
  });

  it('uses one engine on battery below 30 percent, and two otherwise, when not charging', () => {
    expect(plan({ ...DESKTOP, battery: { charging: false, level: 0.29 } }, 1_000_000, OPTS).maxWorkers).toBe(1);
    expect(plan({ ...DESKTOP, battery: { charging: false, level: 0.3 } }, 1_000_000, OPTS).maxWorkers).toBe(2);
    expect(plan({ ...DESKTOP, battery: { charging: false, level: 0.9 } }, 1_000_000, OPTS).maxWorkers).toBe(2);
  });

  it('ignores the battery level while charging', () => {
    expect(plan({ ...DESKTOP, battery: { charging: true, level: 0.05 } }, 1_000_000, OPTS).maxWorkers).toBe(4);
  });

  it('ignores an unknown battery', () => {
    expect(plan({ ...DESKTOP, battery: null }, 1_000_000, OPTS).maxWorkers).toBe(4);
  });

  it('uses one engine in power saving mode', () => {
    expect(plan(DESKTOP, 1_000_000, { lowPower: true }).maxWorkers).toBe(1);
  });

  it('takes the lowest of all the caps', () => {
    const p = plan({ ...DESKTOP, phone: true, memoryGb: 4, saveData: true, battery: { charging: false, level: 0.5 } }, 1_000_000, OPTS);
    expect(p.maxWorkers).toBe(1);
  });
});

describe('plan: nodes', () => {
  it('is 0.15 seconds of search at the measured speed', () => {
    expect(plan(DESKTOP, 1_000_000, OPTS).nodes).toBe(150_000);
    expect(plan(DESKTOP, 500_000, OPTS).nodes).toBe(75_000);
  });

  it('is clamped between 60000 and 150000', () => {
    expect(plan(DESKTOP, 10_000_000, OPTS).nodes).toBe(150_000);
    expect(plan(DESKTOP, 100_000, OPTS).nodes).toBe(60_000);
  });

  it('is 80000 before the speed test has run', () => {
    expect(plan(DESKTOP, null, OPTS).nodes).toBe(80_000);
  });
});

describe('plan: background', () => {
  it('runs in a hidden tab on a charging desktop', () => {
    expect(plan(DESKTOP, 1_000_000, OPTS).background).toBe(true);
  });

  it('runs in a hidden tab on a desktop whose battery is unknown', () => {
    expect(plan({ ...DESKTOP, battery: null }, 1_000_000, OPTS).background).toBe(true);
  });

  it('pauses in a hidden tab on a desktop on battery', () => {
    expect(plan({ ...DESKTOP, battery: { charging: false, level: 0.9 } }, 1_000_000, OPTS).background).toBe(false);
  });

  it('never runs in a hidden tab on a phone', () => {
    expect(plan({ ...DESKTOP, phone: true }, 1_000_000, OPTS).background).toBe(false);
    expect(plan({ ...DESKTOP, phone: true, battery: null }, 1_000_000, OPTS).background).toBe(false);
  });
});

describe('plan: reasons', () => {
  it('always says how many cores are used', () => {
    expect(plan(DESKTOP, 1_000_000, OPTS).reasons[0]).toBe('Using 4 of 8 CPU cores');
  });

  it('names the cap that lowered the count, and no cap that did not', () => {
    expect(plan({ ...DESKTOP, phone: true }, 1_000_000, OPTS).reasons).toContain('Phone: up to 2 engines');
    expect(plan({ ...DESKTOP, cores: 16 }, 1_000_000, OPTS).reasons).toContain('Desktop: up to 4 engines');
    expect(plan({ ...DESKTOP, cores: 3 }, 1_000_000, OPTS).reasons.join(' ')).not.toMatch(/Desktop|Phone/);
  });

  it('gives a reason for each rule that lowers the count, and none for a rule that does not', () => {
    const p = plan({ ...DESKTOP, saveData: true, battery: { charging: false, level: 0.1 } }, 1_000_000, OPTS);
    expect(p.reasons).toEqual([
      'Using 1 of 8 CPU cores',
      'Desktop: up to 4 engines',
      'Data saver on: 1 engine',
      "Search length set for this device's speed",
    ]);
  });

  it('gives the low battery reason when it is the rule that lowers the count', () => {
    const p = plan({ ...DESKTOP, battery: { charging: false, level: 0.1 } }, 1_000_000, OPTS);
    expect(p.reasons).toContain('Low battery: 1 engine');
  });

  it('gives the battery reason for two engines on battery', () => {
    const p = plan({ ...DESKTOP, battery: { charging: false, level: 0.5 } }, 1_000_000, OPTS);
    expect(p.reasons).toContain('On battery: using fewer cores');
  });

  it('gives the memory and power saving reasons', () => {
    expect(plan({ ...DESKTOP, memoryGb: 2 }, 1_000_000, OPTS).reasons).toContain('Low memory (2 GB or less): 1 engine');
    expect(plan({ ...DESKTOP, memoryGb: 4 }, 1_000_000, OPTS).reasons).toContain('Memory 4 GB or less: up to 2 engines');
    expect(plan(DESKTOP, 1_000_000, { lowPower: true }).reasons).toContain('Power saving on: 1 engine');
  });

  it('says the speed is not known yet when there is no measurement', () => {
    expect(plan(DESKTOP, null, OPTS).reasons).toContain('Speed not measured yet: default search length');
  });
});
