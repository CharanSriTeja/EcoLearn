import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  THEME_META_COLORS,
  THEME_STORAGE_KEY,
  normalizeThemeMode,
  readStoredTheme,
  resolveTheme,
  writeStoredTheme,
} from './themeUtils';

const ThemeContext = createContext({
  mode: 'system',
  resolvedTheme: 'light',
  setMode: () => {},
});

function getSystemPrefersDark() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function getSafeStorage() {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function applyThemeToDocument(resolvedTheme) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', resolvedTheme);
  root.style.colorScheme = resolvedTheme;

  const metaColor = THEME_META_COLORS[resolvedTheme] || THEME_META_COLORS.light;
  let metaTag = document.querySelector('meta[name="theme-color"][data-dynamic-theme="true"]');
  if (!metaTag) {
    metaTag = document.createElement('meta');
    metaTag.setAttribute('name', 'theme-color');
    metaTag.setAttribute('data-dynamic-theme', 'true');
    document.head.appendChild(metaTag);
  }
  metaTag.setAttribute('content', metaColor);
}

/**
 * Provides theme state ('light' | 'dark' | 'system'), resolves effective theme,
 * syncs across tabs and live OS preference changes, and avoids first-paint flash.
 */
export function ThemeProvider({ children }) {
  const [mode, setModeState] = useState(() => readStoredTheme(getSafeStorage()));
  const [systemPrefersDark, setSystemPrefersDark] = useState(() => getSystemPrefersDark());

  const resolvedTheme = useMemo(
    () => resolveTheme(mode, systemPrefersDark),
    [mode, systemPrefersDark]
  );

  useEffect(() => {
    applyThemeToDocument(resolvedTheme);
  }, [resolvedTheme]);

  // Enable smooth surface colour transition only AFTER initial paint (prevents load flash)
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const rafId = window.requestAnimationFrame(() => {
      document.documentElement.setAttribute('data-theme-ready', 'true');
    });
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Live OS colour-scheme updates
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event) => {
      setSystemPrefersDark(event.matches);
    };
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    mq.addListener(handleChange);
    return () => mq.removeListener(handleChange);
  }, []);

  // Cross-tab sync via storage event
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleStorage = (event) => {
      if (event.key === THEME_STORAGE_KEY || event.key === null) {
        setModeState(normalizeThemeMode(event.newValue));
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const setMode = useCallback((nextMode) => {
    const normalized = normalizeThemeMode(nextMode);
    setModeState(normalized);
    writeStoredTheme(getSafeStorage(), normalized);
  }, []);

  const value = useMemo(
    () => ({ mode, resolvedTheme, setMode }),
    [mode, resolvedTheme, setMode]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/**
 * Access current theme mode ('light' | 'dark' | 'system'), resolvedTheme ('light' | 'dark'),
 * and setMode(nextMode).
 */
// eslint-disable-next-line react-refresh/only-export-components
export function useTheme() {
  return useContext(ThemeContext);
}

export default ThemeContext;
