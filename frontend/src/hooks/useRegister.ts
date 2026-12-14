import { useMutation } from '@tanstack/react-query';
import { registerUser } from '../api/authApi';
import type { RegisterPayload, RegisterResponse } from '../types/auth';
import type { ApiError } from '../api/client';

export const useRegister = () => {
  return useMutation<RegisterResponse, ApiError, RegisterPayload>({
    mutationFn: registerUser,
  });
};
