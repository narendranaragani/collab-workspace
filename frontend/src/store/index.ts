import { configureStore } from '@reduxjs/toolkit';
import authReducer from './authSlice';
import { loadSession, saveSession } from './session';
import workspaceReducer from './workspaceSlice';

const restoredAuth = loadSession();

export const store = configureStore({
  reducer: {
    auth: authReducer,
    workspace: workspaceReducer,
  },
  preloadedState: restoredAuth ? { auth: restoredAuth } : undefined,
});

let lastAuth = store.getState().auth;
store.subscribe(() => {
  const current = store.getState().auth;
  if (current !== lastAuth) {
    lastAuth = current;
    saveSession(current);
  }
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
