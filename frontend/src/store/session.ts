import type { AuthState } from './authSlice';
import { isAccessTokenValid } from '../utils/token';

const STORAGE_KEY = 'collab.session.v1';

/** Restore a previous session, discarding it if the token has expired. */
export const loadSession = (): AuthState | undefined => {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return undefined;

    const parsed = JSON.parse(raw) as Partial<AuthState>;
    if (parsed.user && parsed.accessToken && isAccessTokenValid(parsed.accessToken)) {
      return { user: parsed.user, accessToken: parsed.accessToken };
    }
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage unavailable or corrupt: start signed out.
  }
  return undefined;
};

export const saveSession = (state: AuthState): void => {
  try {
    if (state.user && state.accessToken) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore quota / privacy-mode errors.
  }
};
