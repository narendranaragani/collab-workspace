import { useMutation } from '@tanstack/react-query';
import { changePassword, updateProfile } from '../api/authApi';
import type { ApiError } from '../api/client';
import { updateUser } from '../store/authSlice';
import { useAppDispatch } from '../store/hooks';
import type {
  ChangePasswordPayload,
  MessageResponse,
  UpdateProfilePayload,
  UpdateProfileResponse,
} from '../types/auth';

export const useUpdateProfile = () => {
  const dispatch = useAppDispatch();
  return useMutation<UpdateProfileResponse, ApiError, UpdateProfilePayload>({
    mutationFn: updateProfile,
    onSuccess: (response) => dispatch(updateUser(response.data.user)),
  });
};

export const useChangePassword = () =>
  useMutation<MessageResponse, ApiError, ChangePasswordPayload>({ mutationFn: changePassword });
