// The "Use less power" setting for background analysis (spec 15 §2). Stored as 'true' or 'false'.
export const LOW_POWER_KEY = 'cc:engine:lowpower';

// Storage that is missing or blocked reads as off.
export function getLowPower(): boolean {
  try {
    return localStorage.getItem(LOW_POWER_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setLowPower(on: boolean): void {
  try {
    localStorage.setItem(LOW_POWER_KEY, on ? 'true' : 'false');
  } catch {
    // Blocked storage: the setting lasts for this page only.
  }
}
