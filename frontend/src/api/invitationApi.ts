import type {
  CreateInvitationPayload,
  CreateInvitationResponse,
  InvitationListResponse,
  PendingInvitationListResponse,
  RejectInvitationResponse,
  WorkspaceDetailResponse,
} from '../types/workspace';
import { apiClient } from './client';

export const fetchWorkspaceInvitations = (
  workspaceId: string
): Promise<InvitationListResponse> => {
  return apiClient<InvitationListResponse>(`/workspaces/${workspaceId}/invitations`);
};

export const createWorkspaceInvitation = (
  workspaceId: string,
  payload: CreateInvitationPayload
): Promise<CreateInvitationResponse> => {
  return apiClient<CreateInvitationResponse>(`/workspaces/${workspaceId}/invitations`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
};

export const fetchMyPendingInvitations = (): Promise<PendingInvitationListResponse> => {
  return apiClient<PendingInvitationListResponse>('/invitations/pending');
};

export const acceptWorkspaceInvitation = (token: string): Promise<WorkspaceDetailResponse> => {
  return apiClient<WorkspaceDetailResponse>(`/invitations/${encodeURIComponent(token)}/accept`, {
    method: 'POST',
  });
};

export const acceptWorkspaceInvitationById = (
  invitationId: string
): Promise<WorkspaceDetailResponse> => {
  return apiClient<WorkspaceDetailResponse>(
    `/invitations/id/${encodeURIComponent(invitationId)}/accept`,
    {
      method: 'POST',
    }
  );
};

export const rejectWorkspaceInvitation = (token: string): Promise<RejectInvitationResponse> => {
  return apiClient<RejectInvitationResponse>(`/invitations/${encodeURIComponent(token)}/reject`, {
    method: 'POST',
  });
};

export const rejectWorkspaceInvitationById = (
  invitationId: string
): Promise<RejectInvitationResponse> => {
  return apiClient<RejectInvitationResponse>(
    `/invitations/id/${encodeURIComponent(invitationId)}/reject`,
    {
      method: 'POST',
    }
  );
};
