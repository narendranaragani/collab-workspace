import { useMutation } from '@tanstack/react-query';
import { loginUser } from '../api/authApi';
import type { ApiError } from '../api/client';
import { setCredentials } from '../store/authSlice';
import { useAppDispatch } from '../store/hooks';
import type { LoginPayload, LoginResponse } from '../types/auth';

export const useLogin = () => {
  const dispatch = useAppDispatch();

  return useMutation<LoginResponse, ApiError, LoginPayload>({
    mutationFn: loginUser,
    onSuccess: (response) => {
      dispatch(
        setCredentials({
          user: response.data.user,
          accessToken: response.data.accessToken,
        })
      );
    },
  });
};
