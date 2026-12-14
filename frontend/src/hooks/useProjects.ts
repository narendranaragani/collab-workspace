import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiError } from '../api/client';
import {
  createProject,
  deleteProject,
  fetchProjectById,
  fetchWorkspaceProjects,
  updateProject,
} from '../api/projectApi';
import type {
  CreateProjectPayload,
  DeleteProjectResponse,
  ProjectDetailResponse,
  ProjectListResponse,
  ProjectStatus,
  UpdateProjectPayload,
} from '../types/project';

export const projectKeys = {
  workspaceAll: (workspaceId: string) => ['workspaces', workspaceId, 'projects'] as const,
  workspaceFiltered: (workspaceId: string, status: ProjectStatus | 'all') =>
    ['workspaces', workspaceId, 'projects', status] as const,
  detail: (projectId: string) => ['projects', projectId] as const,
};

export const useWorkspaceProjects = (
  workspaceId: string,
  status: ProjectStatus | 'all' = 'all'
) => {
  return useQuery<ProjectListResponse, ApiError>({
    queryKey: projectKeys.workspaceFiltered(workspaceId, status),
    queryFn: () => fetchWorkspaceProjects(workspaceId, status),
    enabled: Boolean(workspaceId),
    retry: (failureCount, error) =>
      error.status !== 400 &&
      error.status !== 401 &&
      error.status !== 403 &&
      error.status !== 404 &&
      failureCount < 1,
  });
};

export const useProject = (projectId: string) => {
  return useQuery<ProjectDetailResponse, ApiError>({
    queryKey: projectKeys.detail(projectId),
    queryFn: () => fetchProjectById(projectId),
    enabled: Boolean(projectId),
    retry: (failureCount, error) =>
      error.status !== 400 &&
      error.status !== 401 &&
      error.status !== 403 &&
      error.status !== 404 &&
      failureCount < 1,
  });
};

export const useCreateProject = (workspaceId: string) => {
  const queryClient = useQueryClient();

  return useMutation<ProjectDetailResponse, ApiError, CreateProjectPayload>({
    mutationFn: (payload) => createProject(workspaceId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.workspaceAll(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: ['workspaces', workspaceId, 'activities'] });
    },
  });
};

export const useUpdateProject = (projectId: string, workspaceId?: string) => {
  const queryClient = useQueryClient();

  return useMutation<ProjectDetailResponse, ApiError, UpdateProjectPayload>({
    mutationFn: (payload) => updateProject(projectId, payload),
    onSuccess: (response) => {
      queryClient.setQueryData(projectKeys.detail(projectId), response);
      const targetWorkspaceId = workspaceId ?? response.data.project.workspace;
      void queryClient.invalidateQueries({ queryKey: projectKeys.workspaceAll(targetWorkspaceId) });
      void queryClient.invalidateQueries({
        queryKey: ['workspaces', targetWorkspaceId, 'activities'],
      });
    },
  });
};

export const useDeleteProject = (workspaceId?: string) => {
  const queryClient = useQueryClient();

  return useMutation<DeleteProjectResponse, ApiError, string>({
    mutationFn: deleteProject,
    onSuccess: (_response, projectId) => {
      queryClient.removeQueries({ queryKey: projectKeys.detail(projectId) });
      if (workspaceId) {
        void queryClient.invalidateQueries({ queryKey: projectKeys.workspaceAll(workspaceId) });
        void queryClient.invalidateQueries({ queryKey: ['workspaces', workspaceId, 'activities'] });
      }
    },
  });
};
