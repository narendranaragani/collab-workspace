import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiError } from '../api/client';
import {
  acceptWorkspaceInvitation,
  acceptWorkspaceInvitationById,
  createWorkspaceInvitation,
  fetchMyPendingInvitations,
  fetchWorkspaceInvitations,
  rejectWorkspaceInvitation,
  rejectWorkspaceInvitationById,
} from '../api/invitationApi';
import { useAppDispatch } from '../store/hooks';
import { setActiveWorkspaceId } from '../store/workspaceSlice';
import type {
  CreateInvitationPayload,
  CreateInvitationResponse,
  InvitationListResponse,
  PendingInvitationListResponse,
  RejectInvitationResponse,
  WorkspaceDetailResponse,
} from '../types/workspace';
import { workspaceKeys } from './useWorkspaces';

export const invitationKeys = {
  byWorkspace: (workspaceId: string) => ['workspaces', workspaceId, 'invitations'] as const,
  pending: ['invitations', 'pending'] as const,
};

export const useWorkspaceInvitations = (workspaceId: string, enabled: boolean) => {
  return useQuery<InvitationListResponse, ApiError>({
    queryKey: invitationKeys.byWorkspace(workspaceId),
    queryFn: () => fetchWorkspaceInvitations(workspaceId),
    enabled: Boolean(workspaceId) && enabled,
    retry: (failureCount, error) =>
      error.status !== 401 && error.status !== 403 && error.status !== 404 && failureCount < 1,
  });
};

export const useMyPendingInvitations = (enabled = true) => {
  return useQuery<PendingInvitationListResponse, ApiError>({
    queryKey: invitationKeys.pending,
    queryFn: fetchMyPendingInvitations,
    enabled,
    refetchOnWindowFocus: true,
    retry: (failureCount, error) =>
      error.status !== 401 && error.status !== 403 && failureCount < 1,
  });
};

export const useCreateInvitation = (workspaceId: string) => {
  const queryClient = useQueryClient();

  return useMutation<CreateInvitationResponse, ApiError, CreateInvitationPayload>({
    mutationFn: (payload) => createWorkspaceInvitation(workspaceId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: invitationKeys.byWorkspace(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: ['workspaces', workspaceId, 'activities'] });
    },
  });
};

export const useAcceptInvitation = () => {
  const queryClient = useQueryClient();
  const dispatch = useAppDispatch();

  return useMutation<WorkspaceDetailResponse, ApiError, string>({
    mutationFn: acceptWorkspaceInvitation,
    onSuccess: (response) => {
      const workspaceId = response.data.workspace.id;
      queryClient.setQueryData(workspaceKeys.detail(workspaceId), response);
      dispatch(setActiveWorkspaceId(workspaceId));
      void queryClient.invalidateQueries({ queryKey: workspaceKeys.all });
      void queryClient.invalidateQueries({ queryKey: invitationKeys.pending });
    },
  });
};

export const useAcceptInvitationById = () => {
  const queryClient = useQueryClient();
  const dispatch = useAppDispatch();

  return useMutation<WorkspaceDetailResponse, ApiError, string>({
    mutationFn: acceptWorkspaceInvitationById,
    onSuccess: (response) => {
      const workspaceId = response.data.workspace.id;
      queryClient.setQueryData(workspaceKeys.detail(workspaceId), response);
      dispatch(setActiveWorkspaceId(workspaceId));
      void queryClient.invalidateQueries({ queryKey: workspaceKeys.all });
      void queryClient.invalidateQueries({ queryKey: invitationKeys.pending });
    },
  });
};

export const useRejectInvitation = () => {
  const queryClient = useQueryClient();

  return useMutation<RejectInvitationResponse, ApiError, string>({
    mutationFn: rejectWorkspaceInvitation,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: invitationKeys.pending });
    },
  });
};

export const useRejectInvitationById = () => {
  const queryClient = useQueryClient();

  return useMutation<RejectInvitationResponse, ApiError, string>({
    mutationFn: rejectWorkspaceInvitationById,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: invitationKeys.pending });
    },
  });
};
