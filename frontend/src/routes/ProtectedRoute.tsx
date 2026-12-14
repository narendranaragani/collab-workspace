import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useChatRealtime } from '../hooks/useChatRealtime';
import { useWorkspaceRealtime } from '../hooks/useWorkspaceRealtime';
import { releaseSocket } from '../lib/socket';
import { logout } from '../store/authSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { isAccessTokenValid } from '../utils/token';

export function ProtectedRoute() {
  const location = useLocation();
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const { user, accessToken } = useAppSelector((state) => state.auth);
  const activeWorkspaceId = useAppSelector((state) => state.workspace.activeWorkspaceId);

  const hasValidSession = Boolean(user) && isAccessTokenValid(accessToken);

  useWorkspaceRealtime(activeWorkspaceId, hasValidSession);
  useChatRealtime(hasValidSession);

  useEffect(() => {
    if (!hasValidSession && (user || accessToken)) {
      releaseSocket();
      dispatch(logout());
      queryClient.clear();
    }
  }, [hasValidSession, user, accessToken, dispatch, queryClient]);

  if (!hasValidSession) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
