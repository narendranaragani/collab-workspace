import { useCallback, useSyncExternalStore } from 'react';
import {
  getThemePreference,
  resolveTheme,
  setThemePreference,
  subscribeTheme,
  type ThemePreference,
} from '../lib/theme';

export const useTheme = () => {
  const preference = useSyncExternalStore(subscribeTheme, getThemePreference, () => 'system' as const);
  const resolved = resolveTheme(preference);

  const setPreference = useCallback((next: ThemePreference) => setThemePreference(next), []);
  const toggle = useCallback(
    () => setThemePreference(resolveTheme(getThemePreference()) === 'dark' ? 'light' : 'dark'),
    []
  );

  return { preference, resolved, setPreference, toggle };
};
