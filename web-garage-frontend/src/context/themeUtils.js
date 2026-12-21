export const THEME_STORAGE_KEY = 'ecolearn-theme';
export const VALID_THEME_MODES = ['light', 'dark', 'system'];
export const THEME_META_COLORS = {
  light: '#F4F8F5',
  dark: '#0B1410',
};

/**
 * Normalize an arbitrary stored value to a valid theme mode ('light' | 'dark' | 'system').
 */
export function normalizeThemeMode(value) {
  return VALID_THEME_MODES.includes(value) ? value : 'system';
}

/**
 * Resolve a theme mode into an effective theme ('light' | 'dark').
 */
export function resolveTheme(mode, systemPrefersDark = false) {
  const normalized = normalizeThemeMode(mode);
  if (normalized === 'light') return 'light';
  if (normalized === 'dark') return 'dark';
  return systemPrefersDark ? 'dark' : 'light';
}

/**
 * Safely read the persisted theme mode; falls back to 'system' if storage is blocked.
 */
export function readStoredTheme(storage) {
  try {
    if (!storage || typeof storage.getItem !== 'function') return 'system';
    return normalizeThemeMode(storage.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'system';
  }
}

/**
 * Safely persist the chosen theme mode; no-ops if storage is blocked.
 */
export function writeStoredTheme(storage, mode) {
  const normalized = normalizeThemeMode(mode);
  try {
    if (!storage || typeof storage.setItem !== 'function') return false;
    storage.setItem(THEME_STORAGE_KEY, normalized);
    return true;
  } catch {
    return false;
  }
}
