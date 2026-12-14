import { ClientSession } from 'mongoose';
import { IWorkspaceDocument, Workspace, WorkspaceRole } from '../models/Workspace';
import { AppError } from '../utils/AppError';
import { assertValidObjectId } from '../utils/validation';

export interface WorkspaceAccessContext {
  workspace: IWorkspaceDocument;
  role: WorkspaceRole;
}

export const isWorkspaceMember = (
  workspace: Pick<IWorkspaceDocument, 'members'>,
  userId: string
): boolean => {
  return workspace.members.some((member) => member.user.toString() === userId);
};

export const getMemberRole = (
  workspace: Pick<IWorkspaceDocument, 'members'>,
  userId: string
): WorkspaceRole | null => {
  const member = workspace.members.find((entry) => entry.user.toString() === userId);
  return member ? member.role : null;
};

export const requireWorkspaceAccess = async (
  workspaceId: string,
  userId: string,
  allowedRoles?: readonly WorkspaceRole[],
  session?: ClientSession
): Promise<WorkspaceAccessContext> => {
  assertValidObjectId(workspaceId, 'workspace ID');

  const query = Workspace.findById(workspaceId);
  if (session) {
    query.session(session);
  }

  const workspace = await query;
  if (!workspace) {
    throw new AppError('Workspace not found', 404);
  }

  const role = getMemberRole(workspace, userId);
  if (!role) {
    throw new AppError('You do not have access to this workspace', 403);
  }

  if (allowedRoles && !allowedRoles.includes(role)) {
    throw new AppError('You do not have permission to perform this action', 403);
  }

  return { workspace, role };
};
