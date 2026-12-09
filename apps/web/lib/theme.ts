// Light, dark or system theme. The preference lives in localStorage; the resolved theme is set on <html>.
export type ThemePref = 'system' | 'light' | 'dark';
export type Theme = 'light' | 'dark';

export const THEME_KEY = 'cc:theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

export function isThemePref(value: unknown): value is ThemePref {
  return value === 'system' || value === 'light' || value === 'dark';
}

// Missing or unknown values mean System.
export function readPref(storage: Pick<Storage, 'getItem'> | null = safeStorage()): ThemePref {
  try {
    const value = storage?.getItem(THEME_KEY);
    return isThemePref(value) ? value : 'system';
  } catch {
    return 'system';
  }
}

export function writePref(pref: ThemePref, storage: Pick<Storage, 'setItem'> | null = safeStorage()): void {
  try {
    storage?.setItem(THEME_KEY, pref);
  } catch {
    // Private mode or a full store: the choice still applies for this visit.
  }
}

export function resolve(pref: ThemePref, prefersDark: boolean): Theme {
  if (pref === 'system') return prefersDark ? 'dark' : 'light';
  return pref;
}

let stopFollowing: (() => void) | null = null;

// Sets data-theme and color-scheme on <html>. Only System keeps listening for OS changes.
export function apply(pref: ThemePref): void {
  stopFollowing?.();
  stopFollowing = null;
  if (typeof window === 'undefined') return;

  const query = window.matchMedia(DARK_QUERY);
  const set = () => {
    const theme = resolve(pref, query.matches);
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
  };
  set();
  if (pref === 'system') {
    query.addEventListener('change', set);
    stopFollowing = () => query.removeEventListener('change', set);
  }
}

// Saves the choice and applies it. Used by the Appearance setting.
export function setPref(pref: ThemePref): void {
  writePref(pref);
  apply(pref);
}

// Runs in <head> before first paint, so it cannot import anything. Keep it in step with resolve().
export const THEME_INIT_SCRIPT = `(function(){try{var p=localStorage.getItem('${THEME_KEY}');if(p!=='light'&&p!=='dark')p='system';var t=p==='system'?(matchMedia('${DARK_QUERY}').matches?'dark':'light'):p;var r=document.documentElement;r.dataset.theme=t;r.style.colorScheme=t;}catch(e){}})();`;

function safeStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}
