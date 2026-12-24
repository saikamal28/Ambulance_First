import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export const THEMES = [
  { id: 'ops-navy', name: 'Ops Navy', description: 'Calm navy operations workspace' },
  { id: 'clear-light', name: 'Clear Light', description: 'Bright neutral workspace' },
  { id: 'graphite-dark', name: 'Graphite Dark', description: 'Dark low-glare workspace' },
  { id: 'high-contrast', name: 'High Contrast', description: 'Maximum contrast workspace' },
] as const;

export type AppTheme = (typeof THEMES)[number]['id'];
const THEME_STORAGE_KEY = 'af_theme';
const LAST_LIGHT_THEME_STORAGE_KEY = 'af_last_light_theme';
const LEGACY_THEME_STORAGE_KEY = 'theme';

interface ThemeContextValue {
  theme: AppTheme;
  setTheme: (theme: AppTheme) => void;
  toggleDarkTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isAppTheme(value: string | null): value is AppTheme {
  return THEMES.some((theme) => theme.id === value);
}

function readStoredTheme(): AppTheme {
  try {
    const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (isAppTheme(storedTheme)) return storedTheme;

    const legacyTheme = window.localStorage.getItem(LEGACY_THEME_STORAGE_KEY);
    if (legacyTheme === 'dark') return 'graphite-dark';
  } catch {
    // Storage may be unavailable in private or restricted browsing contexts.
  }
  return 'ops-navy';
}

function readLastLightTheme(): AppTheme {
  try {
    const storedTheme = window.localStorage.getItem(LAST_LIGHT_THEME_STORAGE_KEY);
    if (isAppTheme(storedTheme) && storedTheme !== 'graphite-dark') return storedTheme;
  } catch {
    // Use the default light theme when browser storage is unavailable.
  }
  return 'ops-navy';
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<AppTheme>(readStoredTheme);
  const [lastLightTheme, setLastLightTheme] = useState<AppTheme>(readLastLightTheme);

  const setTheme = useCallback((nextTheme: AppTheme) => {
    setThemeState(nextTheme);
    if (nextTheme !== 'graphite-dark') setLastLightTheme(nextTheme);
  }, []);

  const toggleDarkTheme = useCallback(() => {
    if (theme === 'graphite-dark') {
      setThemeState(lastLightTheme);
      return;
    }
    setLastLightTheme(theme);
    setThemeState('graphite-dark');
  }, [theme, lastLightTheme]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.classList.toggle('dark', theme === 'graphite-dark');
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
      window.localStorage.setItem(LEGACY_THEME_STORAGE_KEY, theme === 'graphite-dark' ? 'dark' : 'light');
      if (theme !== 'graphite-dark') {
        window.localStorage.setItem(LAST_LIGHT_THEME_STORAGE_KEY, theme);
      }
    } catch {
      // The selected theme remains applied for this session if storage is unavailable.
    }
  }, [theme]);

  const value = useMemo(() => ({ theme, setTheme, toggleDarkTheme }), [theme, setTheme, toggleDarkTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within a ThemeProvider');
  return context;
}
