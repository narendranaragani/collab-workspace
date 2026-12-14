import type {
  ChangePasswordPayload,
  MessageResponse,
  UpdateProfilePayload,
  UpdateProfileResponse,
  LoginPayload,
  LoginResponse,
  RegisterPayload,
  RegisterResponse,
} from '../types/auth';
import { apiClient } from './client';

export const registerUser = (payload: RegisterPayload): Promise<RegisterResponse> => {
  return apiClient<RegisterResponse>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
};

export const loginUser = (payload: LoginPayload): Promise<LoginResponse> => {
  return apiClient<LoginResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
};

export const updateProfile = (payload: UpdateProfilePayload): Promise<UpdateProfileResponse> => {
  return apiClient<UpdateProfileResponse>('/auth/me', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
};

export const changePassword = (payload: ChangePasswordPayload): Promise<MessageResponse> => {
  return apiClient<MessageResponse>('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
};

export const googleLogin = (credential: string): Promise<LoginResponse> => {
  return apiClient<LoginResponse>('/auth/google', {
    method: 'POST',
    body: JSON.stringify({ credential }),
  });
};
