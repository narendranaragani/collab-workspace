import type {
  CreateProjectPayload,
  DeleteProjectResponse,
  ProjectDetailResponse,
  ProjectListResponse,
  ProjectStatus,
  UpdateProjectPayload,
} from '../types/project';
import { apiClient } from './client';

export const fetchWorkspaceProjects = (
  workspaceId: string,
  status?: ProjectStatus | 'all',
  limit = 100
): Promise<ProjectListResponse> => {
  const searchParams = new URLSearchParams();
  if (status && status !== 'all') {
    searchParams.set('status', status);
  }
  if (limit) {
    searchParams.set('limit', String(limit));
  }
  const queryString = searchParams.toString();
  const suffix = queryString ? `?${queryString}` : '';
  return apiClient<ProjectListResponse>(`/workspaces/${workspaceId}/projects${suffix}`);
};

export const createProject = (
  workspaceId: string,
  payload: CreateProjectPayload
): Promise<ProjectDetailResponse> => {
  return apiClient<ProjectDetailResponse>(`/workspaces/${workspaceId}/projects`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
};

export const fetchProjectById = (projectId: string): Promise<ProjectDetailResponse> => {
  return apiClient<ProjectDetailResponse>(`/projects/${projectId}`);
};

export const updateProject = (
  projectId: string,
  payload: UpdateProjectPayload
): Promise<ProjectDetailResponse> => {
  return apiClient<ProjectDetailResponse>(`/projects/${projectId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
};

export const deleteProject = (projectId: string): Promise<DeleteProjectResponse> => {
  return apiClient<DeleteProjectResponse>(`/projects/${projectId}`, {
    method: 'DELETE',
  });
};
