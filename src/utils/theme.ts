export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'zenthionix-theme';
export const THEME_COLOR_DARK = '#070913';
export const THEME_COLOR_LIGHT = '#f8fafc';

/**
 * Normalizes any persisted value into a valid ThemePreference.
 * Unknown or missing values safely default to 'system' so mobile/OS theme is respected.
 */
export function parseThemePreference(raw: string | null | undefined): ThemePreference {
  if (raw === 'light' || raw === 'dark' || raw === 'system') {
    return raw;
  }
  return 'system';
}

/**
 * Resolves the active UI theme ('light' | 'dark') given the user's preference
 * and whether the device/OS currently prefers dark mode.
 */
export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): ResolvedTheme {
  if (preference === 'dark') return 'dark';
  if (preference === 'light') return 'light';
  return systemPrefersDark ? 'dark' : 'light';
}

/**
 * Computes the next stored preference when clicking the single Light/Dark switch button.
 * - Toggling opposite to the device's current OS theme stores an explicit override ('light' | 'dark').
 * - Toggling back to match the device's current OS theme returns 'system' so the app resumes
 *   automatically following the mobile/OS theme schedule.
 */
export function nextThemePreference(
  currentResolved: ResolvedTheme,
  systemPrefersDark: boolean,
): ThemePreference {
  const target: ResolvedTheme = currentResolved === 'dark' ? 'light' : 'dark';
  const systemResolved: ResolvedTheme = systemPrefersDark ? 'dark' : 'light';
  return target === systemResolved ? 'system' : target;
}

export function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function readStoredThemePreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    return parseThemePreference(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'system';
  }
}

export function writeStoredThemePreference(preference: ThemePreference): void {
  if (typeof window === 'undefined') return;
  try {
    if (preference === 'system') {
      window.localStorage.removeItem(THEME_STORAGE_KEY);
    } else {
      window.localStorage.setItem(THEME_STORAGE_KEY, preference);
    }
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function applyThemeToDocument(resolved: ResolvedTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const isDark = resolved === 'dark';
  root.classList.toggle('dark', isDark);
  root.style.colorScheme = resolved;
  root.dataset.theme = resolved;

  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) {
    meta.content = isDark ? THEME_COLOR_DARK : THEME_COLOR_LIGHT;
  }
}
