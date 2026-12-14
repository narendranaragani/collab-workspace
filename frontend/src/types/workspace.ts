export type WorkspaceRole = 'owner' | 'admin' | 'member';
export type InvitationRole = 'admin' | 'member';
export type InvitationStatus = 'pending' | 'accepted' | 'rejected' | 'revoked' | 'expired';

export interface WorkspaceMember {
  user: string;
  name?: string;
  email?: string;
  avatarUrl?: string;
  role: WorkspaceRole;
}

export interface Workspace {
  id: string;
  name: string;
  description: string;
  owner: string;
  members: WorkspaceMember[];
  createdAt: string;
  updatedAt: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface CreateWorkspacePayload {
  name: string;
  description?: string;
}

export interface UpdateWorkspacePayload {
  name?: string;
  description?: string;
}

export interface UpdateMemberRolePayload {
  role: InvitationRole;
}

export interface WorkspaceListResponse {
  success: boolean;
  data: {
    workspaces: Workspace[];
    pagination: PaginationMeta;
  };
}

export interface WorkspaceDetailResponse {
  success: boolean;
  message?: string;
  data: {
    workspace: Workspace;
  };
}

export interface DeleteWorkspaceResponse {
  success: boolean;
  message: string;
}

export interface Invitation {
  id: string;
  workspace: string;
  email: string;
  role: InvitationRole;
  invitedBy: string;
  status: InvitationStatus;
  expiresAt: string;
  acceptedBy: string | null;
  acceptedAt: string | null;
  rejectedBy?: string | null;
  rejectedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PendingInvitation {
  id: string;
  workspace: {
    id: string;
    name: string;
    description: string;
  };
  email: string;
  role: InvitationRole;
  invitedBy: {
    id: string;
    name: string;
    email: string;
  } | null;
  status: InvitationStatus;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface PendingInvitationListResponse {
  success: boolean;
  data: {
    invitations: PendingInvitation[];
  };
}

export interface RejectInvitationResponse {
  success: boolean;
  message: string;
  data: {
    invitation: Invitation;
  };
}

export interface EmailDeliveryResult {
  delivered: boolean;
  mode: 'smtp' | 'unconfigured';
  reason?: string;
}

export interface CreateInvitationPayload {
  email: string;
  role: InvitationRole;
}

export interface CreateInvitationResponse {
  success: boolean;
  message: string;
  data: {
    invitation: Invitation;
    emailDelivery: EmailDeliveryResult;
  };
}

export interface InvitationListResponse {
  success: boolean;
  data: {
    invitations: Invitation[];
    pagination: PaginationMeta;
  };
}
