import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiError } from '../api/client';
import {
  createWorkspace,
  deleteWorkspace,
  fetchWorkspaceById,
  fetchWorkspaces,
  removeWorkspaceMember,
  updateWorkspace,
  updateWorkspaceMemberRole,
} from '../api/workspaceApi';
import type {
  CreateWorkspacePayload,
  DeleteWorkspaceResponse,
  UpdateMemberRolePayload,
  UpdateWorkspacePayload,
  WorkspaceDetailResponse,
  WorkspaceListResponse,
} from '../types/workspace';

export const workspaceKeys = {
  all: ['workspaces'] as const,
  detail: (workspaceId: string) => ['workspaces', workspaceId] as const,
};

export const useWorkspaces = () => {
  return useQuery<WorkspaceListResponse, ApiError>({
    queryKey: workspaceKeys.all,
    queryFn: fetchWorkspaces,
    retry: (failureCount, error) => error.status !== 401 && error.status !== 403 && failureCount < 1,
  });
};

export const useWorkspace = (workspaceId: string) => {
  return useQuery<WorkspaceDetailResponse, ApiError>({
    queryKey: workspaceKeys.detail(workspaceId),
    queryFn: () => fetchWorkspaceById(workspaceId),
    enabled: Boolean(workspaceId),
    retry: (failureCount, error) =>
      error.status !== 400 &&
      error.status !== 401 &&
      error.status !== 403 &&
      error.status !== 404 &&
      failureCount < 1,
  });
};

export const useCreateWorkspace = () => {
  const queryClient = useQueryClient();

  return useMutation<WorkspaceDetailResponse, ApiError, CreateWorkspacePayload>({
    mutationFn: createWorkspace,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: workspaceKeys.all });
    },
  });
};

export const useUpdateWorkspace = (workspaceId: string) => {
  const queryClient = useQueryClient();

  return useMutation<WorkspaceDetailResponse, ApiError, UpdateWorkspacePayload>({
    mutationFn: (payload) => updateWorkspace(workspaceId, payload),
    onSuccess: (response) => {
      queryClient.setQueryData(workspaceKeys.detail(workspaceId), response);
      void queryClient.invalidateQueries({ queryKey: workspaceKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['workspaces', workspaceId, 'activities'] });
    },
  });
};

export const useDeleteWorkspace = () => {
  const queryClient = useQueryClient();

  return useMutation<DeleteWorkspaceResponse, ApiError, string>({
    mutationFn: deleteWorkspace,
    onSuccess: (_response, workspaceId) => {
      queryClient.removeQueries({ queryKey: workspaceKeys.detail(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: workspaceKeys.all });
    },
  });
};

export const useUpdateMemberRole = (workspaceId: string) => {
  const queryClient = useQueryClient();

  return useMutation<
    WorkspaceDetailResponse,
    ApiError,
    { memberId: string; payload: UpdateMemberRolePayload }
  >({
    mutationFn: ({ memberId, payload }) => updateWorkspaceMemberRole(workspaceId, memberId, payload),
    onSuccess: (response) => {
      queryClient.setQueryData(workspaceKeys.detail(workspaceId), response);
      void queryClient.invalidateQueries({ queryKey: workspaceKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['workspaces', workspaceId, 'activities'] });
    },
  });
};

export const useRemoveMember = (workspaceId: string) => {
  const queryClient = useQueryClient();

  return useMutation<WorkspaceDetailResponse, ApiError, string>({
    mutationFn: (memberId) => removeWorkspaceMember(workspaceId, memberId),
    onSuccess: (response) => {
      queryClient.setQueryData(workspaceKeys.detail(workspaceId), response);
      void queryClient.invalidateQueries({ queryKey: workspaceKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['workspaces', workspaceId, 'activities'] });
    },
  });
};
