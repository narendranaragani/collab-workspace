import type {
  CreateWorkspacePayload,
  DeleteWorkspaceResponse,
  UpdateMemberRolePayload,
  UpdateWorkspacePayload,
  WorkspaceDetailResponse,
  WorkspaceListResponse,
} from '../types/workspace';
import { apiClient } from './client';

export const fetchWorkspaces = (): Promise<WorkspaceListResponse> => {
  return apiClient<WorkspaceListResponse>('/workspaces');
};

export const fetchWorkspaceById = (workspaceId: string): Promise<WorkspaceDetailResponse> => {
  return apiClient<WorkspaceDetailResponse>(`/workspaces/${workspaceId}`);
};

export const createWorkspace = (
  payload: CreateWorkspacePayload
): Promise<WorkspaceDetailResponse> => {
  return apiClient<WorkspaceDetailResponse>('/workspaces', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
};

export const updateWorkspace = (
  workspaceId: string,
  payload: UpdateWorkspacePayload
): Promise<WorkspaceDetailResponse> => {
  return apiClient<WorkspaceDetailResponse>(`/workspaces/${workspaceId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
};

export const deleteWorkspace = (workspaceId: string): Promise<DeleteWorkspaceResponse> => {
  return apiClient<DeleteWorkspaceResponse>(`/workspaces/${workspaceId}`, {
    method: 'DELETE',
  });
};

export const updateWorkspaceMemberRole = (
  workspaceId: string,
  memberId: string,
  payload: UpdateMemberRolePayload
): Promise<WorkspaceDetailResponse> => {
  return apiClient<WorkspaceDetailResponse>(`/workspaces/${workspaceId}/members/${memberId}/role`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
};

export const removeWorkspaceMember = (
  workspaceId: string,
  memberId: string
): Promise<WorkspaceDetailResponse> => {
  return apiClient<WorkspaceDetailResponse>(`/workspaces/${workspaceId}/members/${memberId}`, {
    method: 'DELETE',
  });
};
