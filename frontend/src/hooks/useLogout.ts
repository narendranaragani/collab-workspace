import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { releaseSocket } from '../lib/socket';
import { logout as logoutAction } from '../store/authSlice';
import { useAppDispatch } from '../store/hooks';

export const useLogout = () => {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const logout = useCallback(() => {
    releaseSocket();
    dispatch(logoutAction());
    queryClient.clear();
    navigate('/login', { replace: true });
  }, [dispatch, queryClient, navigate]);

  return { logout };
};
